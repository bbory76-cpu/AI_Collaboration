import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

export const endpoint = "http://127.0.0.1:43127";
export const headers = { "X-Review-Room":"1", "Content-Type":"application/json", Origin:endpoint };

async function check() {
  try {
    const response = await fetch(endpoint + "/api/status", { headers, signal:AbortSignal.timeout(800) });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export async function ensureRelay() {
  let status = await check();
  if (!status) {
    const relay = fileURLToPath(new URL("./relay.mjs", import.meta.url));
    const child = spawn(process.execPath, [relay], { detached:true, windowsHide:true, stdio:"ignore" });
    child.on("error", () => {});
    child.unref();
    for (let index = 0; index < 40 && !status; index++) {
      await delay(250);
      status = await check();
    }
  }
  if (!status) throw new Error("로컬 검수 연결을 시작할 수 없습니다.");
  if (status.protocol !== 2) throw new Error("이전 버전의 검수 연결이 실행 중입니다. 새 채팅 연결로 교체해야 합니다.");
  if (!status.ready) throw new Error("제미나이와 코덱스 실행 파일을 확인해 주세요.");
  return status;
}

function findBrowserExe() {
  const candidates = [
    process.env.ProgramFiles && `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
    process.env["ProgramFiles(x86)"] && `${process.env["ProgramFiles(x86)"]}\\Google\\Chrome\\Application\\chrome.exe`,
    process.env.LOCALAPPDATA && `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    process.env["ProgramFiles(x86)"] && `${process.env["ProgramFiles(x86)"]}\\Microsoft\\Edge\\Application\\msedge.exe`,
    process.env.ProgramFiles && `${process.env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`
  ].filter(Boolean);
  return candidates.find(p => existsSync(p)) || null;
}

function showChat() {
  const url = endpoint + "/";
  const browser = findBrowserExe();
  if (browser) {
    return new Promise((resolve, reject) => {
      const child = spawn(browser, ["--new-window", url], {
        detached:true, windowsHide:false, stdio:"ignore"
      });
      child.on("error", reject);
      child.unref();
      resolve();
    });
  }
  return new Promise((resolve, reject) => {
    const command = "Start-Process '" + url + "'";
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], {
      windowsHide:true, stdio:"ignore"
    });
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve() : reject(new Error("브라우저에서 채팅을 열 수 없습니다.")));
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const status = await ensureRelay();
    if (!process.argv.includes("--no-open")) await showEldoChat();
    console.log(JSON.stringify({ chatUrl:endpoint + "/", connected:status.ready, pid:status.pid }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

// User-selected dashboard browser. Keep the older launcher above for rollback.
async function showEldoChat() {
  const { openEldoDashboard } = await import('./open-eldo-dashboard.mjs');
  await openEldoDashboard(endpoint + '/#native-room');
}
