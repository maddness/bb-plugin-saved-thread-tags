import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { contract, tagKey } from "./contract";
import type { z } from "zod";

export default function threadTags(bb: BbPluginApi) {
  const db = bb.storage.database();
  bb.storage.migrate(db, [
    `CREATE TABLE tags (
      key TEXT PRIMARY KEY, name TEXT NOT NULL, last_used INTEGER NOT NULL
    )`,
    `CREATE TABLE links (
      tag TEXT NOT NULL REFERENCES tags(key), threadId TEXT NOT NULL,
      title TEXT NOT NULL, projectId TEXT NOT NULL, PRIMARY KEY(tag, threadId)
    )`,
    "CREATE INDEX links_thread ON links(threadId)",
  ]);
  const forgetEmpty = db.prepare("DELETE FROM tags WHERE NOT EXISTS (SELECT 1 FROM links WHERE links.tag = tags.key)");
  const invalidate = () => bb.rpc.experimental_invalidate(["library"]);
  const attach = db.transaction((name: string, threadId: string, title: string, projectId: string) => {
    const key = tagKey(name);
    // A logical counter gives simultaneous uses a stable order across windows.
    db.prepare(`INSERT INTO tags(key,name,last_used)
      VALUES (?, ?, (SELECT COALESCE(MAX(last_used),0)+1 FROM tags))
      ON CONFLICT(key) DO UPDATE SET last_used = excluded.last_used`).run(key, name);
    db.prepare(`INSERT INTO links(tag,threadId,title,projectId) VALUES (?,?,?,?)
      ON CONFLICT(tag,threadId) DO UPDATE SET title=excluded.title, projectId=excluded.projectId`)
      .run(key, threadId, title, projectId);
  });
  const detach = db.transaction((key: string, threadId: string) => {
    const result = db.prepare("DELETE FROM links WHERE tag=? AND threadId=?").run(key, threadId);
    forgetEmpty.run();
    return result.changes > 0;
  });
  const forgetThread = db.transaction((id: string) => {
    const result = db.prepare("DELETE FROM links WHERE threadId=?").run(id);
    if (result.changes) forgetEmpty.run();
    return result.changes;
  });

  // Serialize switches so rapid clicks in two clients retain the same return target.
  let pendingSwitch: Promise<void> = Promise.resolve();
  async function setGrouping(mode: "tags" | "status") {
    const key = "sidebar.threadListProvider";
    const ownProvider = bb.pluginId + "/tags";
    const current = (await bb.sdk.system.uiPreferences.list()).preferences[key];
    if (!current) throw new Error("This bb does not support sidebar list providers.");
    if ((current.value === ownProvider) === (mode === "tags")) return;
    let value = ownProvider;
    if (mode === "tags") {
      await bb.storage.kv.set("previousThreadList", current.value);
    } else {
      const previous = await bb.storage.kv.get<string>("previousThreadList");
      value = previous && previous !== "__automatic__" && previous !== ownProvider ? previous : "thread-list/thread-list";
    }
    await bb.sdk.system.uiPreferences.set({ key, value, expectedRevision: current.revision });
  }

  bb.rpc.register(contract, {
    setGrouping: mode => {
      const write = pendingSwitch.then(() => setGrouping(mode));
      pendingSwitch = write.catch(() => {});
      return write.then(() => null);
    },
    library: async () => {
      type Library = z.infer<typeof contract.library.output>;
      const { plugins } = await bb.sdk.plugins.list();
      return {
        hasSidebar: plugins.some(plugin => plugin.id === "bb-sidebar" && plugin.status === "running"),
        tags: db.prepare<[], Library["tags"][number]>("SELECT key,name FROM tags ORDER BY last_used DESC").all(),
        links: db.prepare<[], Library["links"][number]>("SELECT tag,threadId,title,projectId FROM links ORDER BY rowid DESC").all(),
      };
    },
    attach: async ({ name, threadId }) => {
      const thread = await bb.sdk.threads.get({ threadId });
      if (thread.deletedAt !== null) throw new Error("This thread has been deleted.");
      attach(name.normalize("NFC"), thread.id, thread.title || thread.titleFallback || thread.id, thread.projectId);
      invalidate();
      return true;
    },
    detach: ({ name, threadId }) => {
      const removed = detach(tagKey(name), threadId);
      if (removed) invalidate();
      return removed;
    },
  });
  bb.experimental_hooks.on("thread.delete_finalize", ({ threadId }) => {
    if (forgetThread(threadId)) invalidate();
    return { action: "proceed" };
  });
}
