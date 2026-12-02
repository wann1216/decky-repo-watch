const manifest = {"name":"开源更新查询"};
const API_VERSION = 2;
const internalAPIConnection = window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit;
if (!internalAPIConnection) {
    throw new Error('[@decky/api]: Failed to connect to the loader as as the loader API was not initialized. This is likely a bug in Decky Loader.');
}
let api;
try {
    api = internalAPIConnection.connect(API_VERSION, manifest.name);
}
catch {
    api = internalAPIConnection.connect(1, manifest.name);
    console.warn(`[@decky/api] Requested API version ${API_VERSION} but the running loader only supports version 1. Some features may not work.`);
}
if (api._version != API_VERSION) {
    console.warn(`[@decky/api] Requested API version ${API_VERSION} but the running loader only supports version ${api._version}. Some features may not work.`);
}
const call = api.call;
const toaster = api.toaster;
const definePlugin = (fn) => {
    return (...args) => {
        return fn(...args);
    };
};

const getRepos = () => call("get_repos");
const addRepo = (url) => call("add_repo", url);
const removeRepo = (key) => call("remove_repo", key);
const checkAll = () => call("check_all");
const markSeen = (key) => call("mark_seen", key);
// 每个平台一套颜色，和 Vela 的多色点缀一致
const PLATFORM = {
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
};
function shortDate(s) {
    if (!s)
        return "";
    return s.replace("T", " ").replace("Z", "").slice(0, 16);
}
function RepoCard({ repo, onChanged }) {
    const [focused, setFocused] = SP_REACT.useState(false);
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
    return (SP_JSX.jsxs(DFL.Focusable, { onFocus: () => setFocused(true), onBlur: () => setFocused(false), style: {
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
        }, children: [SP_JSX.jsx("div", { style: {
                    position: "absolute",
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: 3,
                    background: up ? AMBER : plat.fg,
                    opacity: focused ? 1 : 0.75,
                } }), SP_JSX.jsxs("div", { style: { flex: 1, minWidth: 0, overflow: "hidden", paddingLeft: 4 }, children: [SP_JSX.jsxs("div", { style: { display: "flex", alignItems: "center", gap: 5, minWidth: 0 }, children: [SP_JSX.jsx("span", { style: {
                                    fontSize: 9,
                                    padding: "0 5px",
                                    borderRadius: 3,
                                    background: plat.bg,
                                    color: plat.fg,
                                    flexShrink: 0,
                                    fontWeight: 600,
                                }, children: plat.label }), SP_JSX.jsxs("span", { style: {
                                    fontSize: 12,
                                    fontWeight: 600,
                                    color: "#ffffff",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }, children: [repo.owner, "/", repo.repo] })] }), SP_JSX.jsxs("div", { style: { display: "flex", alignItems: "center", gap: 5, marginTop: 3 }, children: [ver ? (SP_JSX.jsx("span", { style: {
                                    fontSize: 9,
                                    padding: "0 5px",
                                    borderRadius: 3,
                                    background: verChanged ? "rgba(252,211,77,0.18)" : "rgba(56,189,248,0.14)",
                                    color: verChanged ? AMBER : CYAN_SOFT,
                                    fontWeight: 600,
                                }, children: ver })) : null, SP_JSX.jsxs("span", { style: { fontSize: 10, color: "#94a3b8" }, children: [date ? shortDate(date) : "—", up ? (verChanged ? " · 有新版本" : " · 有新提交") : " · 已是最新", repo.error ? " · " + repo.error : ""] })] }), msg ? (SP_JSX.jsx("div", { style: {
                            fontSize: 10,
                            color: "#cbd5e1",
                            marginTop: 2,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            opacity: 0.9,
                        }, children: msg })) : null] }), up ? (SP_JSX.jsx(DFL.DialogButton, { style: {
                    ...smallBtn,
                    color: "#0b1220",
                    background: AMBER,
                    border: "none",
                    fontWeight: 700,
                }, onClick: async (e) => {
                    e.stopPropagation();
                    await markSeen(repo.key);
                    onChanged();
                }, children: "\u5DF2\u8BFB" })) : null, SP_JSX.jsx(DFL.DialogButton, { style: { ...smallBtn, color: "#94a3b8" }, onClick: async (e) => {
                    e.stopPropagation();
                    await removeRepo(repo.key);
                    onChanged();
                }, children: "\u00D7" })] }));
}
const Content = () => {
    const [repos, setRepos] = SP_REACT.useState([]);
    const [url, setUrl] = SP_REACT.useState("");
    const [busy, setBusy] = SP_REACT.useState(false);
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
        }
        finally {
            setBusy(false);
        }
    };
    SP_REACT.useEffect(() => {
        (async () => {
            await refresh();
            await doCheck(true);
            const t = setInterval(() => doCheck(true), 15 * 60 * 1000);
            return () => clearInterval(t);
        })();
    }, []);
    const submit = async () => {
        const v = url.trim();
        if (!v)
            return;
        setBusy(true);
        try {
            const r = await addRepo(v);
            if (r?.ok) {
                setUrl("");
                await refresh();
                toaster.toast({ title: "已添加", body: r.repo.owner + "/" + r.repo.repo });
            }
            else {
                toaster.toast({ title: "添加失败", body: r?.error || "链接无法识别" });
            }
        }
        finally {
            setBusy(false);
        }
    };
    const updates = repos.filter((r) => r.has_update).length;
    return (SP_JSX.jsxs(SP_JSX.Fragment, { children: [SP_JSX.jsx(DFL.PanelSection, { title: updates > 0 ? "监视中 · " + updates + " 有更新" : "监视中", children: repos.length === 0 ? (SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx("div", { style: { fontSize: 11, color: "#94a3b8", padding: "6px 2px" }, children: "\u8FD8\u6CA1\u6709\u4ED3\u5E93\uFF0C\u628A\u94FE\u63A5\u7C98\u5230\u4E0B\u9762\u6DFB\u52A0\u3002" }) })) : (repos.map((r) => (SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(RepoCard, { repo: r, onChanged: refresh }) }, r.key)))) }), SP_JSX.jsxs(DFL.PanelSection, { title: "\u6DFB\u52A0\u4ED3\u5E93", children: [SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(DFL.TextField, { label: "\u94FE\u63A5", value: url, onChange: (e) => setUrl(e.target.value) }) }), SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsxs(DFL.Focusable, { style: { display: "flex", gap: 6, width: "100%" }, children: [SP_JSX.jsx(DFL.DialogButton, { style: { ...smallBtn, flex: 1, height: 32, lineHeight: "32px", background: CYAN, color: "#0b1220", border: "none", fontWeight: 700 }, onClick: submit, disabled: busy, children: "\u6DFB\u52A0" }), SP_JSX.jsx(DFL.DialogButton, { style: { ...smallBtn, flex: 1, height: 32, lineHeight: "32px", color: CYAN_SOFT }, onClick: () => doCheck(false), disabled: busy, children: busy ? "检查中…" : "立即检查" })] }) }), SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx("div", { style: { fontSize: 9, color: "#94a3b8", padding: "0 2px", opacity: 0.8 }, children: "github.com \u00B7 gitlab.com \u00B7 gitee.com" }) })] })] }));
};
var index = definePlugin(() => ({
    name: "开源更新查询",
    titleView: SP_JSX.jsx("div", { className: DFL.staticClasses.Title, children: "\u5F00\u6E90\u66F4\u65B0\u67E5\u8BE2" }),
    content: SP_JSX.jsx(Content, {}),
    icon: (SP_JSX.jsxs("svg", { viewBox: "0 0 24 24", width: "1em", height: "1em", fill: "currentColor", children: [SP_JSX.jsx("path", { d: "M6 3a3 3 0 100 6 3 3 0 000-6zm12 0a3 3 0 100 6 3 3 0 000-6zM6 15a3 3 0 100 6 3 3 0 000-6zm0-5v2a4 4 0 004 4h4a2 2 0 012 2v-1a2 2 0 00-2-2h-4a4 4 0 01-4-4z" }), SP_JSX.jsx("path", { d: "M12 9h4a4 4 0 004-4V4h-2v1a2 2 0 01-2 2h-4z" })] })),
    onDismount() { },
}));

export { index as default };
//# sourceMappingURL=index.js.map
