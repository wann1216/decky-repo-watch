import asyncio
import json
import os
import re
import time
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import aiohttp
import decky

STATE_FILE = "repos.json"
UA = {"User-Agent": "repo-watch-decky/1.1"}
DAY = 24 * 3600


def log(msg: str) -> None:
    try:
        decky.logger.info(msg)
    except Exception:
        pass


def parse_repo_url(url: str) -> Optional[Dict[str, str]]:
    """把仓库链接解析成 {platform, host, owner, repo, key, url}。"""
    url = (url or "").strip()
    if not url:
        return None
    if not re.match(r"^https?://", url):
        url = "https://" + url
    m = re.match(r"^https?://([^/]+)/([^/]+)/([^/#?]+)", url)
    if not m:
        return None
    host, owner, repo = m.group(1).lower(), m.group(2), m.group(3)
    repo = re.sub(r"\.git$", "", repo)
    if host.endswith("github.com"):
        platform = "github"
    elif "gitlab" in host:
        platform = "gitlab"
    elif host.endswith("gitee.com"):
        platform = "gitee"
    else:
        platform = "gitea"  # 自建 Gitea / Forgejo（如 git.eden-emu.dev）
    return {
        "platform": platform,
        "host": host,
        "owner": owner,
        "repo": repo,
        "key": f"{platform}:{host}/{owner}/{repo}",
        "url": f"https://{host}/{owner}/{repo}",
    }


class Plugin:
    def __init__(self) -> None:
        self.repos: List[Dict[str, Any]] = []
        self._path = ""
        self._session: Optional[aiohttp.ClientSession] = None
        self._task: Optional[asyncio.Task] = None
        self._stop = False

    # ---------- 存储 ----------
    def _data_dir(self) -> str:
        """decky 不同版本的 DECKY_PLUGIN_SETTINGS_DIR 不一定是环境变量，自己兜底。"""
        d = (getattr(decky, "DECKY_PLUGIN_SETTINGS_DIR", "") or "").strip()
        if d:
            return d
        base = (getattr(decky, "DECKY_PLUGIN_DIR", "") or "").strip()
        name = os.path.basename(base.rstrip("/")) if base else "RepoWatch"
        if not name:
            name = "RepoWatch"
        return os.path.expanduser(os.path.join("~", "homebrew", "data", name))

    def _load(self) -> None:
        d = self._data_dir()
        os.makedirs(d, exist_ok=True)
        self._path = os.path.join(d, STATE_FILE)
        log("data dir: " + d)
        if os.path.exists(self._path):
            try:
                with open(self._path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, list):
                    self.repos = data
                    # 补齐手写条目缺的字段（host / platform / key）
                    for r in self.repos:
                        if not r.get("host") or not r.get("platform"):
                            info = parse_repo_url(r.get("url", ""))
                            if info:
                                r.setdefault("host", info["host"])
                                r.setdefault("platform", info["platform"])
                                r.setdefault("owner", info["owner"])
                                r.setdefault("repo", info["repo"])
                                r.setdefault("key", info["key"])
            except Exception as e:
                log(f"load failed: {e}")

    def _save(self) -> None:
        try:
            with open(self._path, "w", encoding="utf-8") as f:
                json.dump(self.repos, f, ensure_ascii=False, indent=2)
        except Exception as e:
            log(f"save failed: {e}")

    # ---------- 网络 ----------
    async def _http(self) -> aiohttp.ClientSession:
        if self._session is None or self._session.closed:
            timeout = aiohttp.ClientTimeout(total=15)
            # decky 自带的 Python 没有系统 CA，直接用默认 context 会
            # CERTIFICATE_VERIFY_FAILED；这里显式指定证书包。
            ctx = None
            try:
                import ssl as _ssl

                for p in (
                    "/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem",
                    "/etc/ssl/certs/ca-certificates.crt",
                    "/etc/ssl/cert.pem",
                ):
                    if os.path.exists(p):
                        ctx = _ssl.create_default_context(cafile=p)
                        break
                if ctx is None:
                    try:
                        import certifi

                        ctx = _ssl.create_default_context(cafile=certifi.where())
                    except Exception:
                        ctx = _ssl._create_unverified_context()
            except Exception as e:
                log("ssl ctx failed: " + str(e))
            conn = aiohttp.TCPConnector(ssl=ctx) if ctx is not None else None
            self._session = aiohttp.ClientSession(
                timeout=timeout, headers=UA, connector=conn
            )
        return self._session

    async def _fetch_head(self, item: Dict[str, str]) -> Optional[Dict[str, str]]:
        """最新一次提交：sha / message / date / author。"""
        s = await self._http()
        p, host, owner, repo = item["platform"], item["host"], item["owner"], item["repo"]
        if p == "github":
            url = f"https://api.github.com/repos/{owner}/{repo}/commits?per_page=1"
            headers = {"Accept": "application/vnd.github+json"}
        elif p == "gitlab":
            proj = quote(f"{owner}/{repo}", safe="")
            url = f"https://{host}/api/v4/projects/{proj}/repository/commits?per_page=1"
            headers = {}
        elif p == "gitee":
            url = f"https://gitee.com/api/v5/repos/{owner}/{repo}/commits?per_page=1"
            headers = {}
        else:  # gitea / forgejo
            url = f"https://{host}/api/v1/repos/{owner}/{repo}/commits?limit=1"
            headers = {}
        try:
            async with s.get(url, headers=headers) as r:
                if r.status != 200:
                    log(f"{item['key']} commits HTTP {r.status}")
                    return None
                data = await r.json()
        except Exception as e:
            log(f"{item['key']} commits error: {e}")
            return None
        if not isinstance(data, list) or not data:
            return None
        c = data[0]
        sha = c.get("sha") or c.get("id") or ""
        commit = c.get("commit") or {}
        msg = commit.get("message") or c.get("message") or c.get("title") or ""
        date = (commit.get("author") or {}).get("date") or c.get("committed_date") or c.get("created_at") or ""
        who = (commit.get("author") or {}).get("name") or c.get("author_name") or ""
        return {"sha": sha, "message": msg.split("\n")[0][:120], "date": date, "author": who}

    async def _fetch_version(self, item: Dict[str, str]) -> str:
        """最新发行版 / tag 名称，取不到返回空串。"""
        s = await self._http()
        p, host, owner, repo = item["platform"], item["host"], item["owner"], item["repo"]
        try:
            if p == "github":
                async with s.get(
                    f"https://api.github.com/repos/{owner}/{repo}/releases/latest",
                    headers={"Accept": "application/vnd.github+json"},
                ) as r:
                    if r.status == 200:
                        d = await r.json()
                        tag = d.get("tag_name") or d.get("name") or ""
                        if tag:
                            return str(tag)
                async with s.get(
                    f"https://api.github.com/repos/{owner}/{repo}/tags?per_page=1",
                    headers={"Accept": "application/vnd.github+json"},
                ) as r:
                    if r.status == 200:
                        d = await r.json()
                        if isinstance(d, list) and d:
                            return str(d[0].get("name") or "")
            elif p == "gitlab":
                proj = quote(f"{owner}/{repo}", safe="")
                async with s.get(
                    f"https://{host}/api/v4/projects/{proj}/repository/tags?per_page=1"
                ) as r:
                    if r.status == 200:
                        d = await r.json()
                        if isinstance(d, list) and d:
                            return str(d[0].get("name") or "")
            elif p == "gitea":
                async with s.get(
                    f"https://{host}/api/v1/repos/{owner}/{repo}/releases?limit=1"
                ) as r:
                    if r.status == 200:
                        d = await r.json()
                        if isinstance(d, list) and d:
                            return str(d[0].get("tag_name") or d[0].get("name") or "")
                async with s.get(
                    f"https://{host}/api/v1/repos/{owner}/{repo}/tags?limit=1"
                ) as r:
                    if r.status == 200:
                        d = await r.json()
                        if isinstance(d, list) and d:
                            return str(d[0].get("name") or "")
            else:
                async with s.get(
                    f"https://gitee.com/api/v5/repos/{owner}/{repo}/releases/latest"
                ) as r:
                    if r.status == 200:
                        d = await r.json()
                        tag = d.get("tag_name") or d.get("name") or ""
                        if tag:
                            return str(tag)
        except Exception as e:
            log(f"{item['key']} version error: {e}")
        return ""

    # ---------- 对外接口 ----------
    async def get_repos(self) -> List[Dict[str, Any]]:
        return self.repos

    async def add_repo(self, url: str) -> Dict[str, Any]:
        info = parse_repo_url(url)
        if not info:
            return {"ok": False, "error": "只支持 GitHub / GitLab / Gitee 的仓库链接"}
        if any(r.get("key") == info["key"] for r in self.repos):
            return {"ok": False, "error": "已经在监视列表里了"}
        head = await self._fetch_head(info)
        ver = await self._fetch_version(info)
        item = {
            "key": info["key"],
            "platform": info["platform"],
            "url": info["url"],
            "owner": info["owner"],
            "repo": info["repo"],
            "name": info["repo"],
            "sha": (head or {}).get("sha", ""),
            "message": (head or {}).get("message", ""),
            "date": (head or {}).get("date", ""),
            "author": (head or {}).get("author", ""),
            "version": ver,
            "has_update": False,
            "checked_at": int(time.time()),
            "error": "" if head else "获取失败（网络或私有仓库）",
        }
        self.repos.append(item)
        self._save()
        return {"ok": True, "repo": item}

    async def remove_repo(self, key: str) -> Dict[str, Any]:
        self.repos = [r for r in self.repos if r.get("key") != key]
        self._save()
        return {"ok": True}

    async def check_all(self) -> List[Dict[str, Any]]:
        """并发检查全部仓库：新提交 + 新版本。"""
        async def one(item: Dict[str, Any]) -> None:
            head, ver = await asyncio.gather(
                self._fetch_head(item), self._fetch_version(item)
            )
            item["checked_at"] = int(time.time())
            if not head:
                item["error"] = "获取失败"
                return
            item["error"] = ""
            old_sha = item.get("sha") or ""
            sha_new = bool(old_sha) and head["sha"] != old_sha
            old_ver = item.get("version") or ""
            ver_new = bool(old_ver) and bool(ver) and ver != old_ver
            item["has_update"] = sha_new or ver_new
            item["latest_sha"] = head["sha"]
            item["latest_message"] = head["message"]
            item["latest_date"] = head["date"]
            item["latest_author"] = head["author"]
            item["latest_version"] = ver or old_ver

        if self.repos:
            await asyncio.gather(*[one(r) for r in self.repos])
        self._save()
        return self.repos

    async def mark_seen(self, key: str) -> Dict[str, Any]:
        for r in self.repos:
            if r.get("key") == key:
                if r.get("latest_sha"):
                    r["sha"] = r["latest_sha"]
                    r["message"] = r.get("latest_message", "")
                    r["date"] = r.get("latest_date", "")
                if r.get("latest_version"):
                    r["version"] = r["latest_version"]
                r["has_update"] = False
        self._save()
        return {"ok": True}

    async def set_auto(self, enabled: bool) -> Dict[str, Any]:
        decky.settings_flush() if hasattr(decky, "settings_flush") else None
        self._auto = bool(enabled)
        return {"ok": True, "auto": self._auto}

    # ---------- 每日自动检查 ----------
    async def _daily_loop(self) -> None:
        while not self._stop:
            try:
                last = max([r.get("checked_at", 0) for r in self.repos] or [0])
                if self.repos and (time.time() - last) >= DAY:
                    log("daily check: start")
                    await self.check_all()
                    log("daily check: done")
            except Exception as e:
                log(f"daily loop error: {e}")
            await asyncio.sleep(3600)  # 每小时看一次是否到点，到 24h 就查

    # ---------- 生命周期 ----------
    async def _main(self) -> None:
        self._auto = True
        self._load()
        log(f"开源更新查询 loaded, {len(self.repos)} repos")
        try:
            if self.repos:
                await self.check_all()
                log("initial check done")
        except Exception as e:
            log("initial check failed: " + str(e))
        self._task = asyncio.create_task(self._daily_loop())

    async def _unload(self) -> None:
        self._stop = True
        if self._task:
            self._task.cancel()
        if self._session and not self._session.closed:
            await self._session.close()
        log("开源更新查询 unloaded")
