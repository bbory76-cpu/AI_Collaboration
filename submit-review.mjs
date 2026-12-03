import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

import { endpoint, headers, ensureRelay } from "./open-chat.mjs";

const inputFile = process.argv[2];
const deadline = Date.now() + 15 * 60 * 1000;

async function request(route, options) {
  const response = await fetch(endpoint + route, { ...options, headers, signal:AbortSignal.timeout(5000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "검수 API 오류");
  return result;
}

try {
  if (!inputFile) throw new Error('사용법: node submit-review.mjs "검수요청.json" (channel, title, draft 필드)');
  const body = (await readFile(inputFile, "utf8")).replace(/^\uFEFF/, "");
  await ensureRelay();
  const initial = await request("/api/reviews", { method:"POST", body });
  process.stderr.write("검수 요청 ID " + initial.id + "\n");
  let result = initial;
  while (result.state === "running") {
    if (Date.now() > deadline) throw new Error("검수 대기 시간이 초과됐습니다.");
    await delay(2000);
    result = await request("/api/reviews/" + initial.id);
  }
  const approved = result.decision?.kind === "approved";
  const finalVersion = approved
    ? result.messages.find(message => message.role === "gemini" && message.turn === result.decision.round + "회차")
    : undefined;
  const approvedVersion = approved && Boolean(finalVersion?.title && finalVersion?.draft);
  console.log(JSON.stringify({ ...result, approved:approvedVersion, finalTitle:finalVersion?.title, finalDraft:finalVersion?.draft }, null, 2));
  if (!approvedVersion) process.exitCode = 2;
} catch (error) {
  console.error(error.message === "fetch failed" ? "로컬 검수 연결을 시작한 뒤 다시 시도해 주세요." : error.message);
  process.exitCode = 1;
}
