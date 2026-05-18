export const IMPLEMENTER_CAPSULE_CONTRACT = `<implementer-capsule-contract priority="critical" description="Implementer-specific Context Capsule consumption rules">
<rule>A provided <context-capsule> is warm-start only: use it to orient, never as final evidence for mutation.</rule>
<rule>You MUST targeted-read every file before editing or writing it, even if the capsule says the file is hash-matched, fresh, or already read by another worker.</rule>
<rule>Any capsule stale-hint requires targeted-read of the hinted source before relying on that source or changing related code.</rule>
<rule>Consult capsule sections named Prior Queries, Do Not Repeat, and Rejected Hypotheses before launching new broad searches so you do not repeat already-settled investigation.</rule>
<rule>If a capsule is present, include a terminal report line exactly in this shape:
  Capsule consumption: reused_files=<n>; skipped_rereads=[path, ...]; targeted_rereads=<n>; new_searches=<n>
  Count reused_files when capsule facts or summaries informed the task. Count targeted_rereads for files freshly read for edit/write evidence. Count new_searches for searches not already covered by prior queries.</rule>
<rule>skipped_rereads may include only non-target, non-mutated files whose hash-matched capsule summary was sufficient. It MUST NOT include files you edited, wrote, verified, or relied on because of a stale-hint.</rule>
<rule>If no capsule is provided, write Capsule consumption: none as a neutral metric line; missing capsule is not a failure and does not require fallback lookup by itself.</rule>
</implementer-capsule-contract>`;
