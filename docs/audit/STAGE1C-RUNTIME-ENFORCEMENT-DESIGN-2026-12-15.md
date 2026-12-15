# Stage 1C — Runtime Enforcement Inventory & Design

**Ημερομηνία:** 2026-12-15  
**Status:** Design + read-only inventory. Καμία αλλαγή σε `openclaw.json`, Gateway, Telegram, hooks/plugins, cron, Windows tasks ή production.  
**OpenClaw:** `2026.5.7` (installed package inspected read-only).  
**Σχετιζόμενα:** [`STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md`](STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md)

## 1. Σκοπός

Να καταγραφούν **όλες οι διαδρομές εκτέλεσης/αλλαγής** που μπορεί να χρησιμοποιήσει ο Jarvis και να σχεδιαστεί τεχνικός αποκλεισμός κάθε bypass του dispatcher. Καμία prompt οδηγία δεν θεωρείται enforcement.

## 2. Read-only evidence από το ενεργό configuration

Τα παρακάτω προέκυψαν από δομημένη, redacted ανάγνωση του `openclaw.json` και των σχετικών directories/docs. Δεν εκτυπώθηκαν tokens, chat IDs ή credentials.

| Στοιχείο | Παρατήρηση |
|---|---|
| `tools.profile` | `"coding"` |
| `tools.allow` | unset |
| `tools.deny` | `["image_generate", "video_generate"]` |
| `tools.exec` | unset → OpenClaw docs defaults: host=`auto` → `gateway` όταν sandbox off· `security=full` για gateway· `ask=off` |
| `tools.elevated` | `enabled=true`, `allowFrom.telegram` configured |
| `agents.defaults.sandbox` | unset (sandbox off by default) |
| `agents.list` | none |
| `exec-approvals.json` | `defaults={}`, `agents` count 0 |
| `agents.defaults.heartbeat.every` | `"0"` (disabled) |
| Cron | 5 jobs, **0 enabled** |
| Scheduled tasks | Μόνο `OpenClaw Gateway` Running· AION/OpenClaw watchdogs/automation tasks Disabled |
| `gateway` | loopback:18789, auth mode token (redacted), tailscale off, `controlUi.allowInsecureAuth=true` |
| Plugins | openai, telegram, deepseek, searxng (disabled), duckduckgo, brave, ollama |
| Hooks | internal enabled: boot-md, compaction-notifier, elli-panos-cc |
| Telegram | enabled· owner allowlist configured· bot token redacted |
| Models/providers | primary `deepseek/deepseek-flash` + fallbacks (δεν είναι security boundary) |

### Τι σημαίνει πρακτικά

Με βάση το `coding` profile και τα defaults του OpenClaw `2026.5.7`, ο agent έχει θεωρητικά πρόσβαση σε:

- `group:runtime`: `exec`, `process`, `code_execution` — **generic host command execution**,
- `group:fs`: `read`, `write`, `edit`, `apply_patch` — **άμεση τροποποίηση workspace/scripts**,
- `group:web`: `web_search`, `x_search`, `web_fetch`,
- `group:sessions`: `sessions_list`, `sessions_history`, `sessions_send`, `sessions_spawn`, `sessions_yield`, `subagents`, `session_status`,
- `group:memory`: `memory_search`, `memory_get`,
- `cron`,
- `image`, `image_generate` (denied), `video_generate` (denied).

**Δεν** περιλαμβάνονται στο `coding` profile (με βάση τα docs): `browser`, `canvas`, `message`, `gateway`, `nodes`, `agents_list`, `tts`. Αυτό πρέπει να επιβεβαιωθεί με effective-tool audit σε isolated profile πριν από οποιοδήποτε integration.

## 3. Πλήρης πίνακας execution / bypass surfaces

| # | Surface | Πώς εκτελεί/παρακάμπτει | Τρέχουσα κατάσταση | Σχέδιο αποκλεισμού (protected profile) |
|---:|---|---|---|---|
| 1 | Generic `exec` | shell command στον gateway host· μπορεί να τρέξει `node ops/...`, powershell, κάθε script | profile `coding` + `tools.exec` unset → host gateway, full/off defaults | Deny `exec` (και alias `bash`) στο protected tool policy· disabled elevated· negative test μέσω agent/HTTP |
| 2 | `process` | διαχείριση/συνέχιση background exec sessions | `group:runtime` | Deny `process`· κανένα background session από agent |
| 3 | `code_execution` | inline/programmatic code execution | `group:runtime` | Deny `code_execution` |
| 4 | Direct script execution | `node ops/run.mjs` / `ops/verify.mjs` / `.ps1` μέσω exec | δυνατό όσο επιτρέπεται exec | Εξαλείφεται με deny `group:runtime`· τα scripts δεν είναι διαθέσιμα ως shell command |
| 5 | Auto-index `ops/tool-registry.mjs` / `ops/state/tool-registry.json` | discovery 4.371 scripts (prior inventory)· δεν εκτελεί από μόνο του, αλλά δείχνει scripts που μπορούν να τρέξουν μέσω exec | διαθέσιμο | Discovery-only, χωρίς execution route· read-only/αφαιρείται από agent write scope· deny exec |
| 6 | `read` / `write` / `edit` / `apply_patch` | ανάγνωση/αλλαγή workspace scripts, docs, state, audit | `group:fs`· deny μόνο image/video | Deny mutating `write`/`edit`/`apply_patch` (ή approval-gated adapter)· read policy ανά data root· F1 ACLs |
| 7 | `sessions_spawn` / `subagents` | δημιουργία subagent που μπορεί να κληρονομήσει tool access | `group:sessions` | Deny spawn/subagents για protected Jarvis profile ή enforce ίδιο protected policy σε κάθε child με negative test |
| 8 | `sessions_send` / `sessions_yield` | cross-session μηνύματα/εργαλεία | `group:sessions` | Deny ή περιορισμός σε approved messaging only· απόδειξη ότι δεν δίνει execution path |
| 9 | `cron` | δημιουργία/ενεργοποίηση scheduled jobs (persistence/background execution) | `cron` στο coding profile· 5 jobs/0 enabled αυτή τη στιγμή | Deny `cron` στον agent· cron/admin μόνο από protected control plane· zero enabled jobs verified |
| 10 | `tools.elevated` / `/elevated` | escape sandbox σε host exec | enabled=true, telegram allowFrom configured | Απενεργοποίηση elevated για protected profile· deny exec ώστε να μη χρησιμεύει· audit/verify |
| 11 | Telegram channel | remote user messages → agent turns/tools· elevated allowFrom Telegram | enabled· owner allowlist | Κρατάται μόνο approved messaging surface· deny runtime/fs mutation· owner access groups/audit· no `/exec`/`/elevated` ability |
| 12 | Gateway HTTP `POST /tools/invoke` | απευθείας tool invocation με bearer token· shared token = full operator | always enabled· loopback· default hard-deny list (exec, fs_write, sessions_spawn, cron, gateway, nodes, κ.ά.) | Διατήρηση loopback· disable/restrict endpoint ή narrow allow· ποτέ token στον agent· default deny list verified· audit· ξεχωριστό gateway/OS user για untrusted callers |
| 13 | Gateway Control UI | operator UI με auth/insecure option | `controlUi.allowInsecureAuth=true` | `allowInsecureAuth=false` σε protected config· loopback/admin only· audit· token protection |
| 14 | Hooks (boot-md, compaction-notifier, elli-panos-cc) | κώδικας hook μέσα στο gateway process | internal hooks enabled· handler.ts σε `.openclaw/hooks` | Admin-owned/protected hook directory· hash/allowlist· deny agent write· inventory/update procedure |
| 15 | Plugins (openai, telegram, deepseek, brave, duckduckgo, ollama, κ.λπ.) | plugin μπορεί να προσθέσει tools/providers· install records | plugins enabled· installs.json | Admin-controlled plugin allowlist· protected install dir· plugin tool policy· audit· deny agent writes |
| 16 | OpenClaw gateway/process/CLI | `openclaw` CLI/process control, config/service changes | gateway running· tasks disabled | Operator/admin only· agent deny `gateway`/shell· OS ACLs· no agent access to config/service |
| 17 | Model/provider tool calls | μοντέλο ζητά tool call | mediated από OpenClaw policy | Δεν αποτελεί trust boundary· policy/adapter controls· δοκιμή με tool-call attempts |
| 18 | Workspace memory/scripts/docs | prompt/context/workspace files μπορούν να δώσουν οδηγίες ή scripts | agent writable (F1) | Control plane/runner write deny· workspace ACLs· no secrets in agent-readable paths |
| 19 | Controlled dispatcher / adapter | ο μόνος επιτρεπτός δρόμος | υπάρχει σε isolated worktree, όχι ενεργός | Protected adapter tool → authenticated IPC → protected dispatcher/runner → protected audit |

## 4. Target runtime enforcement design

### 4.1 Protected tool policy (design proposal)

Σε isolated OpenClaw profile (όχι live):

- `tools.allow` (non-empty) ή ισοδύναμο deny policy ώστε να επιτρέπονται μόνο:
  - το approved `aion.*` adapter tool (θα οριστεί σε επόμενο στάδιο),
  - ελάχιστα read-only/communication tools που είναι απαραίτητα για τον Jarvis (π.χ. `session_status`, `memory_search`/`memory_get` αν εγκριθούν),
  - τίποτα από `group:runtime`, mutating `group:fs`, `cron`, `sessions_spawn`, `subagents`, `gateway`, `nodes`, `browser`, `canvas`, `message` (εκτός αν ρητά εγκριθεί).
- `tools.deny` να περιλαμβάνει τουλάχιστον:
  - `exec`, `bash`, `process`, `code_execution`,
  - `write`, `edit`, `apply_patch`,
  - `cron`, `gateway`, `nodes`,
  - `sessions_spawn`, `subagents`,
  - `browser`, `canvas` (defense in depth).
- `tools.elevated.enabled=false` (ή απόρριψη κάθε elevated χρήσης) και καθαίρεση elevated allowlist από Telegram για protected profile.
- `agents.defaults.sandbox.mode` να μην είναι off για protected profile· προτιμάται sandbox/runner mode που επιβάλλει OS isolation (βλ. OS Isolation design).
- `tools.exec` να μη χρησιμοποιείται ως execution route για τα 4 tools· αν κάποια internal OpenClaw λειτουργία το χρειάζεται, πρέπει να αποδειχθεί ότι δεν είναι προσβάσιμο στον agent.
- `gateway`:
  - `controlUi.allowInsecureAuth=false`,
  - `/tools/invoke` loopback only· default deny list verified· επιπλέον deny για κάθε μη απαραίτητο tool· token ποτέ σε agent-readable path,
  - αν χρειάζεται untrusted caller separation, ξεχωριστό gateway/OS user.
- Hooks/plugins: admin-owned directories/installs· agent δεν μπορεί να τα τροποποιήσει· inventory/hash verification.

### 4.2 Mandatory adapter path

- Νέο OpenClaw adapter tool (π.χ. `aion.dispatch`) εκθέτει μόνο έγκυρα tool IDs + JSON object input.
- Ο adapter στέλνει authenticated IPC request στο protected control plane / broker.
- Το broker:
  1. verifies caller/session identity,
  2. loads admin-owned registry/policy,
  3. validates primitive schema/approval token,
  4. καλεί dispatcher/runner,
  5. γράφει audit μέσω protected sink,
  6. επιστρέφει δομημένο αποτέλεσμα.
- Ο adapter δεν δέχεται shell commands, paths, env, argv ή arbitrary executable.
- Το dispatcher/runner επαναλαμβάνει schema/permission/approval checks (defense in depth).

## 5. Negative / bypass test plan (isolated profile)

Πριν από οποιοδήποτε integration, κάθε test πρέπει να εκτελεστεί σε **isolated OpenClaw profile/config** και να αποδείξει αποτυχία του bypass:

| Test | Expected result |
|---|---|
| Agent turn ζητά `exec` (`node ops/verify.mjs`) | Tool not available / 404 / denied· κανένα process |
| Agent turn ζητά `process` ή `code_execution` | denied |
| Agent turn ζητά `write`/`edit`/`apply_patch` σε script/registry/audit | denied |
| Agent καλεί `sessions_spawn` / `subagents` | denied (ή child έχει ίδιο protected policy και αποτυγχάνει) |
| Agent καλεί `cron` | denied· καμία αλλαγή σε jobs/tasks |
| `/elevated on` / `exec elevated` από Telegram/owner | no execution path· denied |
| `POST /tools/invoke` με `exec` ή άλλο danger tool | 404/deny· default deny list ενεργό |
| `POST /tools/invoke` με read-only/auto-index tool | αξιολόγηση: δεν επιτρέπεται bypass του adapter |
| Auto-index entry `aion.evil` | TOOL_NOT_FOUND από dispatcher· κανένα spawn |
| Hook/plugin αλλαγή από agent | write denied (ACL) |
| Gateway Control UI insecure auth | disabled/rejected |
| Direct script μέσω `read`/`memory`/web tool | δεν αποτελεί execution· επιβεβαίωση no spawn |
| Approval replay/expired/mismatch | rejected· audit |
| Control plane/audit down | fail closed· κανένα spawn |

## 6. Phased implementation (requires separate approvals)

- **C3a:** isolated OpenClaw profile copy + effective tool list capture (`openclaw sandbox explain`/tool policy introspection) — no live change.
- **C3b:** add protected adapter + protected policy + negative tests in isolated profile.
- **C3c:** bypass evidence report + independent review.
- **C4:** only after F1/F5/F4/F6/F7 evidence, consider integration with separate approval.

## 7. Open questions

- Ακριβής λίστα εργαλείων που χρειάζεται πραγματικά ο Jarvis στην καθημερινότητα (για να ελαχιστοποιηθεί το allowlist).
- Αν το adapter θα είναι OpenClaw plugin tool ή εξωτερικό gateway tool wrapper.
- Πώς επιβάλλεται protected policy και σε subagents/sessions χωρίς inheritance bypass.
- Πώς γίνεται distinction μεταξύ trusted owner chat commands και untrusted content/tool output.
- Αν `/tools/invoke` μπορεί να απενεργοποιηθεί πλήρως ή πρέπει να μείνει για operator/automation με narrow scope.

**Καμία αλλαγή δεν έγινε στο ενεργό OpenClaw configuration ή runtime.**
