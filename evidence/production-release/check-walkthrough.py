"""Offline consistency checks for the selected live fields. No new live claims."""
import json
from pathlib import Path

if not __debug__:
    raise RuntimeError("Assertions required")
root = Path(__file__).resolve().parent


def read(name):
    return json.loads((root / name).read_text())


def rows(name):
    return [json.loads(line) for line in (root / name).read_text().splitlines()]


discovery = read("dual-discovery-20261218-112059.json")
assert discovery["allClean"] and discovery["distinctSubjects"]
assert set(discovery["profiles"]) == {"a", "b"}
for identity in discovery["profiles"].values():
    assert identity["signatureAndProfileMatch"] and identity["cleanSite"]
    assert identity["total"] == identity["unsuffixed"] == 8
    assert identity["development"] == 0

events = rows("apclean-trace.jsonl")
workflow = rows("apclean-workflow.jsonl")
record = read("apclean-e2.json")
proof = record["proof"]
tools = set(read("site-binding.json")["tools"])
assert len(tools) == 8
assert {e["tool"] for e in events if e.get("statusCode") == 200} == tools
tests = [e for e in events if e.get("operation") in ("builder-test", "verifier-test")]
assert [(e["profile"], e["testsPassed"], e["testsFailed"], e["exitCode"]) for e in tests] == [
    ("a", 2, 1, 1), ("a", 3, 0, 0), ("b", 3, 0, 0)]
assert tests[0]["gitCommitSha"] != tests[1]["gitCommitSha"]
assert tests[1]["gitCommitSha"] == tests[2]["gitCommitSha"] == proof["gitCommitSha"]
assert [e["commit"] for e in record["history"]] == [e["gitCommitSha"] for e in tests[:2]]
assert record["actorProfilesMatched"] and record["identicalExports"]
assert proof["trustLevel"] == "E2" and proof["runNumber"] == 2
assert record["history"][1]["verdicts"] == [
    {"reqId": f"REQ-{i}", "status": "PASS"} for i in range(1, 4)]
votes = [e for e in events if e.get("tool") == "record-verification-verdict"]
assert [e["statusCode"] for e in votes] == [400, 200]
assert votes[-1]["profile"] == "b" and votes[-1]["state"] == "VERIFIED_READY_FOR_DONE"
exports = [e for e in events if e.get("exportShaMatches")]
assert {e["profile"] for e in exports} == {"a", "b"}
assert all(e["exportHash"] == record["markdownSHA256"] and
           e["markdownJsonMatch"] and e["independentActorMatch"] for e in exports)
assert any(e.get("error") == "RECORD_UNAVAILABLE" and e["statusCode"] == 409 for e in events)
assert any(e.get("gate") == "CLEAR" and e.get("trust") == "E2" and
           sorted(e["effects"]) == [["AUDIT_COMMENT","DONE"]] + [["CLOSE_SUBTASK","DONE"]]*3
           for e in events)
denial, = [e for e in workflow if e.get("action") == "premature Done"]
done, = [e for e in workflow if e.get("action") == "approved Done"]
assert denial["http"] == 400 and denial["agentProofDenial"] and denial["statusUnchanged"]
assert done["http"] == 204 and done["expectedStatus"] and done["doneName"]
assert denial["at"] < votes[-1]["time"] < exports[0]["time"] < done["at"] < exports[-1]["time"]
jira = read("apclean-jira-final.json")
assert jira["projectAndParentsMatched"]
assert set(jira["issues"]) == {f"APCLEAN-{i}" for i in range(1,5)}
assert all(v["statusIsDone"] and v["category"] == "done" for v in jira["issues"].values())
assert set(done["children"]) == {t["subTaskKey"] for t in record["trace"]}
print("PASS: archived clean-site walkthrough consistent. Release sign-off outside scope.")
