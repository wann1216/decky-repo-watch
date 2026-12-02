import {
  DialogButton,
  PanelSection,
  PanelSectionRow,
  TextField,
  Focusable,
  staticClasses,
} from "@decky/ui";
import { call, toaster, definePlugin } from "@decky/api";
import { useEffect, useState } from "react";

type Repo = {
  key: string;
  platform: string;
  url: string;
  owner: string;
  repo: string;
  name: string;
  sha: string;
  message: string;
  date: string;
  version?: string;
  latest_version?: string;
  latest_message?: string;
  latest_date?: string;
  has_update: boolean;
  checked_at?: number;
  error?: string;
};

const getRepos = () => call<[], Repo[]>("get_repos");
const addRepo = (url: string) => call<[string], any>("add_repo", url);
const removeRepo = (key: string) => call<[string], any>("remove_repo", key);
const checkAll = () => call<[], Repo[]>("check_all");
const markSeen = (key: string) => call<[string], any>("mark_seen", key);

// 每个平台一套颜色，和 Vela 的多色点缀一致
const PLATFORM: Record<string, { label: string; bg: string; fg: string }> = {
  github: { label: "GitHub", bg: "rgba(226,232,240,0.14)", fg: "#e2e8f0" },
  gitlab: { label: "GitLab", bg: "rgba(252,211,77,0.16)", fg: "#fcd34d" },
  gitee: { label: "Gitee", bg: "rgba(248,113,113,0.16)", fg: "#fca5a5" },
};

const CYAN = "#38bdf8";
const CYAN_SOFT = "#7dd3fc";
const AMBER = "#fcd34d";

const smallBtn = {
  minWidth: 0,
  width: "auto",
  height: 26,
  padding: "0 8px",
  fontSize: 11,
  lineHeight: "26px",
  borderRadius: 6,
  flexShrink: 0,
} as const;

function shortDate(s?: string): string {
  if (!s) return "";
  return s.replace("T", " ").replace("Z", "").slice(0, 16);
}

function RepoCard({ repo, onChanged }: { repo: Repo; onChanged: () => void }) {
  const [focused, setFocused] = useState(false);
  const up = !!repo.has_update;
  const plat = PLATFORM[repo.platform] || {
    label: repo.platform,
    bg: "rgba(148,163,184,0.14)",
    fg: "#cbd5e1",
  };
  const msg = repo.latest_message || repo.message;
  const date = repo.latest_date || repo.date;
  const ver = repo.latest_version || repo.version || "";
  const verChanged = up && !!repo.latest_version && repo.latest_version !== repo.version;

  return (
    <Focusable
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        padding: "9px 11px",
        borderRadius: 12,
        color: "#e2e8f0",
        overflow: "hidden",
        background: focused
          ? up
            ? "linear-gradient(135deg, rgba(56,189,248,0.46), rgba(125,211,252,0.20))"
            : "linear-gradient(135deg, rgba(203,213,225,0.28), rgba(148,163,184,0.14))"
          : up
          ? "linear-gradient(135deg, rgba(56,189,248,0.22), rgba(125,211,252,0.06))"
          : "linear-gradient(135deg, rgba(148,163,184,0.13), rgba(148,163,184,0.05))",
        border: focused
          ? "2px solid #ffffff"
          : up
          ? "1px solid rgba(56,189,248,0.55)"
          : "1px solid rgba(148,163,184,0.16)",
        boxShadow: focused
          ? "0 0 0 2px rgba(56,189,248,0.9), 0 6px 16px rgba(0,0,0,0.45)"
          : up
          ? "0 2px 10px rgba(56,189,248,0.18)"
          : "none",
        transform: focused ? "scale(1.012)" : "none",
        transition: "all 120ms ease-out",
      }}
    >
      {/* 左侧色条 */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: 3,
          background: up ? AMBER : plat.fg,
          opacity: focused ? 1 : 0.75,
        }}
      />

      <div style={{ flex: 1, minWidth: 0, overflow: "hidden", paddingLeft: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
          <span
            style={{
              fontSize: 9,
              padding: "0 5px",
              borderRadius: 3,
              background: plat.bg,
              color: plat.fg,
              flexShrink: 0,
              fontWeight: 600,
            }}
          >
            {plat.label}
          </span>
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "#ffffff",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {repo.owner}/{repo.repo}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 3 }}>
          {ver ? (
            <span
              style={{
                fontSize: 9,
                padding: "0 5px",
                borderRadius: 3,
                background: verChanged ? "rgba(252,211,77,0.18)" : "rgba(56,189,248,0.14)",
                color: verChanged ? AMBER : CYAN_SOFT,
                fontWeight: 600,
              }}
            >
              {ver}
            </span>
          ) : null}
          <span style={{ fontSize: 10, color: "#94a3b8" }}>
            {date ? shortDate(date) : "—"}
            {up ? (verChanged ? " · 有新版本" : " · 有新提交") : " · 已是最新"}
            {repo.error ? " · " + repo.error : ""}
          </span>
        </div>

        {msg ? (
          <div
            style={{
              fontSize: 10,
              color: "#cbd5e1",
              marginTop: 2,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              opacity: 0.9,
            }}
          >
            {msg}
          </div>
        ) : null}
      </div>

      {up ? (
        <DialogButton
          style={{
            ...smallBtn,
            color: "#0b1220",
            background: AMBER,
            border: "none",
            fontWeight: 700,
          }}
          onClick={async (e) => {
            e.stopPropagation();
            await markSeen(repo.key);
            onChanged();
          }}
        >
          已读
        </DialogButton>
      ) : null}

      <DialogButton
        style={{ ...smallBtn, color: "#94a3b8" }}
        onClick={async (e) => {
          e.stopPropagation();
          await removeRepo(repo.key);
          onChanged();
        }}
      >
        ×
      </DialogButton>
    </Focusable>
  );
}

const Content = () => {
  const [repos, setRepos] = useState<Repo[]>([]);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => setRepos(await getRepos());

  const doCheck = async (silent = false) => {
    setBusy(true);
    try {
      const list = await checkAll();
      setRepos(list);
      const n = list.filter((r) => r.has_update).length;
      if (!silent) {
        toaster.toast({
          title: "检查完成",
          body: n > 0 ? n + " 个仓库有更新" : "全部已是最新",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    (async () => {
      await refresh();
      await doCheck(true);
      const t = setInterval(() => doCheck(true), 15 * 60 * 1000);
      return () => clearInterval(t);
    })();
  }, []);

  const submit = async () => {
    const v = url.trim();
    if (!v) return;
    setBusy(true);
    try {
      const r = await addRepo(v);
      if (r?.ok) {
        setUrl("");
        await refresh();
        toaster.toast({ title: "已添加", body: r.repo.owner + "/" + r.repo.repo });
      } else {
        toaster.toast({ title: "添加失败", body: r?.error || "链接无法识别" });
      }
    } finally {
      setBusy(false);
    }
  };

  const updates = repos.filter((r) => r.has_update).length;

  return (
    <>
      <PanelSection title={updates > 0 ? "监视中 · " + updates + " 有更新" : "监视中"}>
        {repos.length === 0 ? (
          <PanelSectionRow>
            <div style={{ fontSize: 11, color: "#94a3b8", padding: "6px 2px" }}>
              还没有仓库，把链接粘到下面添加。
            </div>
          </PanelSectionRow>
        ) : (
          repos.map((r) => (
            <PanelSectionRow key={r.key}>
              <RepoCard repo={r} onChanged={refresh} />
            </PanelSectionRow>
          ))
        )}
      </PanelSection>

      <PanelSection title="添加仓库">
        <PanelSectionRow>
          <TextField label="链接" value={url} onChange={(e) => setUrl(e.target.value)} />
        </PanelSectionRow>
        <PanelSectionRow>
          <Focusable style={{ display: "flex", gap: 6, width: "100%" }}>
            <DialogButton
              style={{ ...smallBtn, flex: 1, height: 32, lineHeight: "32px", background: CYAN, color: "#0b1220", border: "none", fontWeight: 700 }}
              onClick={submit}
              disabled={busy}
            >
              添加
            </DialogButton>
            <DialogButton
              style={{ ...smallBtn, flex: 1, height: 32, lineHeight: "32px", color: CYAN_SOFT }}
              onClick={() => doCheck(false)}
              disabled={busy}
            >
              {busy ? "检查中…" : "立即检查"}
            </DialogButton>
          </Focusable>
        </PanelSectionRow>
        <PanelSectionRow>
          <div style={{ fontSize: 9, color: "#94a3b8", padding: "0 2px", opacity: 0.8 }}>
            github.com · gitlab.com · gitee.com
          </div>
        </PanelSectionRow>
      </PanelSection>
    </>
  );
};

export default definePlugin(() => ({
  name: "开源更新查询",
  titleView: <div className={staticClasses.Title}>开源更新查询</div>,
  content: <Content />,
  icon: (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor">
      <path d="M6 3a3 3 0 100 6 3 3 0 000-6zm12 0a3 3 0 100 6 3 3 0 000-6zM6 15a3 3 0 100 6 3 3 0 000-6zm0-5v2a4 4 0 004 4h4a2 2 0 012 2v-1a2 2 0 00-2-2h-4a4 4 0 01-4-4z" />
      <path d="M12 9h4a4 4 0 004-4V4h-2v1a2 2 0 01-2 2h-4z" />
    </svg>
  ),
  onDismount() {},
}));
