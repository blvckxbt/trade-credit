TRADE CREDIT — Codex execution plan
Версия 1.1 · 7 декабря 2026 · Solana Perps & Prediction Markets Hackathon
0. Инструкция агенту Codex
Ты ведущий full-stack / Solana инженер. Твоя задача — не просто написать план или макет, а последовательно собрать проверяемый MVP по этому файлу. Начни с проверки текущего репозитория, затем выполняй этапы в порядке P0–P8. Не переписывай существующий проект без необходимости. Если репозиторий пуст — создай проект. Не задавай вопросы по несущественным деталям, выбирай простые обратимые решения. При блокере, требующем доступа, разрешения или денег, останови только соответствующую ветку и продолжи безопасные независимые задачи.
- Создай AGENTS.md с краткими правилами из этого ТЗ; оригинал положи в docs/PLAN.md.
- Создай docs/PROGRESS.md: чекбоксы этапов, состояние, команды проверки, результаты, ссылки на логи, блокеры, следующее действие. Статусы TODO / IN_PROGRESS / PASS / BLOCKED / PARTIAL. Не отмечай PASS без фактической проверки.
- Сначала получи доказательства технической реализуемости, затем полируй интерфейс. Не расходуй время на архитектуру общего назначения, автогенерацию десятков страниц или повторение уже успешных тестов.
- После каждого этапа запускай релевантные проверки, обновляй журнал, делай небольшой коммит, если рабочее дерево и доступ позволяют. Не коммить ключи, .env, кошельки и RPC credentials. Не пушь и не публикуй без явно предоставленных полномочий.
- Не выдумывай методы SDK, адреса контрактов, результаты тестов, котировки, транзакции, PnL или факт интеграции. Используй версии библиотек, реально установленные в проекте. Проверяй README, исходники, типы и runnable examples. Зафиксируй lockfile.
- Не отправляй реальные сделки, не покупай токены, не используй реальные средства и не запрашивай seed-фразу. Mainnet-транзакции выключены по умолчанию. Не обходи ограничения юрисдикций, авторизации или доступа. Локальные тесты только если допустимы условиями используемых компонентов. При сомнении — offline fixtures, без обращения к ограниченным сервисам, пока владелец проекта не подтвердит разрешение.
- Если сборка не работает после двух осмысленных попыток, зафиксируй причину, минимальный reproducer и выбери следующий безопасный путь. Не бесконечно меняй версии и стек. Не скрывай частично готовую интеграцию.
- Главная цель: к дедлайну иметь воспроизводимый прототип, демонстрацию и честное описание его статуса. Точные дедлайн и требования конкурса проверь на официальной странице; ориентир ранее обсуждался как 9 декабря 07:00 UTC+10, но не считать его подтвержденным без проверки.
1. Продукт
Название (рабочее): Trade Credit. Слоган: Trade with your stocks. Don't sell them.

Problem: владелец токенизированных акций хочет получить маржу для торговли perpetual futures, не продавая инвестиционный портфель. Сейчас он самостоятельно управляет кредитом, кошельком, торговой маржой и погашением долга.

Solution: некастодиальный интерфейс / слой оркестрации существующих DeFi-протоколов. Пользователь подписывает операции своим Solana-кошельком. SPYx используется как залог Kamino; USDC займа поступает в Phoenix Perps; пользователь открывает SOL perpetual long/short. При закрытии позиция и кредит обрабатываются в согласованном workflow.

Не обещать: торговлю без риска, гарантированное сохранение акций, отсутствие ликвидации, кредит без процентов, гарантированное исполнение ордера или атомарность до ее доказательства. Акции обременены залогом и могут быть ликвидированы; долг сохраняется после потери маржи.

Конкурентное позиционирование: Kraken/Backpack предлагают мультиактивное обеспечение на централизованных площадках; Vanna — близкий кредитно-торговый продукт, Draw — пример платежной интеграции залога. Наш фокус — узкий связанный жизненный цикл займа и perp через имеющиеся протоколы, без собственного кредитного пула. Не утверждать «первый в мире» или отсутствие конкурентов; текущий статус конкурентов перепроверить для питча.

Platform vision: Today users trade through our interface. Tomorrow, any compatible DEX or wallet can add a “Trade with Stocks” button through the Trade Credit SDK. The product is a reusable non-custodial credit orchestration layer, not a new exchange or lending pool. MVP proves this via one supported lending/perps pair and an independent SDK consumer; additional venues require adapters and verification.

Cross-chain vision: Bring existing xStocks collateral from supported EVM networks to Solana via the issuer’s public xBridge (Chainlink CCIP), then use Kamino and Phoenix. This mobilizes collateral, not a shared order book, remote pledge or new liquidity pool. The bridge leg settles asynchronously before Solana borrowing. No cross-chain atomicity claim.

Сценарий MVP: SPYx → Kamino USDC loan → Phoenix SOL-PERP (точный symbol из market metadata) → Close & Repay. Один кошелек, один актив залога, один рынок займа, одна изолированная торговая позиция, если isolation подтвержден. Long и short. Не использовать средства, принадлежащие другим позициям пользователя.

Не делать до сдачи: собственный токен, пул, oracle, custody, KYC-систему, AI, рефералку, полноценный мультичейн-исполнитель (допустим отдельный ограниченный P3B), prediction markets, автотрейдинг, stop-loss automation, условные заявки, полноценный терминал, регистрацию, базу данных, onchain program ради галочки. CPI-программа допустима только если необходима для ключевого доказательства и укладывается в бюджет времени; по умолчанию не нужна.
2. Архитектура и ограничения
- React + Vite + TypeScript strict; Tailwind CSS / shadcn/ui (или существующие UI компоненты); npm либо текущий package manager, один lockfile; актуальная совместимая Node LTS. Vitest; Playwright только основные E2E.
- Solana wallet connector, совместимый с выбранной версией SDK и форматом транзакции. Пользователь подписывает сообщения/транзакции локально. Никаких серверных signer для клиентских средств.
- @kamino-finance/klend-sdk и @ellipsis-labs/rise (Phoenix perpetuals, не legacy spot SDK). SDK могут использовать разные версии Solana API: исследуй @solana/kit и solana/web3.js, сделай явный адаптер instruction/signers, не конвертируй данные через any.
- Все суммы onchain — bigint / BN в base units; decimals, lot/tick sizes и округление брать из резервов, токенов и market metadata. USD для UI — форматирование, не источник истинности.
- По умолчанию SPA + статический хостинг. Если RPC требует закрытого ключа или CORS блокирует разрешенный read-only доступ — минимальный Fastify proxy с allowlist, rate limit, таймаутом и проверкой входных данных. Не строить backend заранее. Не передавать приватные ключи и подписи серверу.
- Три режима с постоянным видимым индикатором: DEMO — полностью локальные детерминированные mock adapters; LOCAL INTEGRATION — реальные program binaries/fixtures, локальное исполнение; LIVE READ ONLY — разрешенные публичные данные без отправки транзакций. Не смешивать источники, не показывать симуляцию как реальный трейд. Mainnet write не является deliverable MVP.
- Локальная демо-сессия не должна зависеть от внешних API, ключей, RPC или финансирования. Для настоящего PoC использовать совместимый локальный validator/fixture harness; LiteSVM Rust fixture Phoenix полезен, но сам по себе не доказывает совместную работу с Kamino. Не предполагать, что обе программы есть в devnet.
Предлагаемая структура (адаптировать под существующий репозиторий):
src/
  app/                 # providers, routing, configuration
  components/          # reusable visual components
  features/credit/     # collateral, borrow, debt, limits
  features/trade/      # ticket, position, close, repay
  domain/              # money, risk, workflow, types
  integrations/kamino/ # real adapter
  integrations/phoenix/# real adapter
  integrations/solana/ # wallet, tx builder, simulation
  integrations/demo/   # deterministic fake providers
  state/               # query state, journal, recovery
  pages/               # landing, dashboard, how it works
scripts/poc/           # reproducible technical proofs
fixtures/              # allowed public snapshots/test data
 tests/                # unit, integration, e2e
 docs/                 # PLAN, PROGRESS, INTEGRATION, RISK, SUBMISSION
Data model / adapter contracts (предлагаемые локальные интерфейсы, не имена методов SDK)
- LendingAdapter: getReserves, getObligation, quoteBorrow, buildDeposit, buildBorrow, buildRepay, buildWithdraw.
- PerpsAdapter: getMarket, getTrader, quoteOrder, buildRegisterIfNeeded, buildDepositMargin, buildOpen, buildClose, buildWithdrawMargin.
- TxEngine: build, simulate, inspect, signAndSend (только разрешенная локальная сеть), confirm, reconcile.
- TradeSession: wallet, cluster, collateral mint, lending market, obligation, trader/subaccount, market, mode, principal, confirmed debt, position size, fill price, timestamps, status, tx signatures if real, last confirmed step.
- Quote: snapshot slot/time, collateral price/source, reserve capacity, estimated debt/APR/APY (не смешивать), margin, leverage, notional, fee, funding estimate, expected fill/price bound, expiry, warning flags. Поля unknown отображать как unavailable, не как 0.
- WorkflowPlan: ordered actions, expected balance changes, user approvals, atomicity flag, expected pre/post conditions, recovery instructions.
Не хранить истинное состояние займа в localStorage. Можно сохранять только черновик/идентификатор сессии и публичные подтвержденные подписи с привязкой к кошельку, сети, счетам; после перезагрузки перечитать onchain состояние. Нельзя приписывать весь долг Kamino одной позиции, если obligation уже содержит другие займы. Для MVP использовать отдельный допустимый obligation/subaccount, либо отказать в запуске при посторонних позициях/долгах и объяснить ограничение.
3. P0 — проверка среды и источников (20–40 мин, timebox)
- [ ] Осмотреть repo, git status, package.json, tooling, доступные файлы и разрешения. Создать журнал и зафиксировать текущую базовую сборку.
- [ ] Проверить официальный конкурс: дедлайн с часовым поясом, трек, поля заявки, требования к репозиторию, видео, live demo, условия участия и получения приза. Записать ссылки и дату проверки. Владелец проекта решает вопросы eligibility. Не регистрироваться/не отправлять заявку самостоятельно.
- [ ] Прочитать действующие условия Phoenix, Kamino, xStocks и конкурса. Phoenix публично указывает ограничения, в том числе по гражданству. Не использовать API, кошельки и сервисы в нарушение условий; нельзя считать независимую интеграцию или localnet автоматическим исключением. Если допустимость не подтверждена, статус permission BLOCKED; продолжить offline интерфейс, тесты на собственных fixtures и подготовку вопросов организаторам.
- [ ] Проверить реальные npm версии и исходники SDK; записать их в docs/INTEGRATION.md. Проверить совместимость типов, Node, browser, wallet, license. Не использовать произвольные сниппеты с неизвестных сайтов.
Gate P0: список версий, режимов, официальных адресов/источников, ограничения и команды запуска задокументированы. Нет неподтвержденных транзакций.
4. P1 — технический spike (1–3 часа максимум до пересмотра)
Цель: выяснить, можно ли связать кредит и perpetual futures без собственного контракта. Не начинать сложный UI раньше.
P1.1 Kamino
- [ ] Найти canonical SPYx mint через официальные источники, decimals и конкретный lending market, где одновременно допустимы SPYx collateral и USDC debt. Не брать mint только по тикеру. Проверить token program, reserve status, borrow limits, liquidity, oracle freshness, borrow factor, elevation group, supply cap, borrow cap, fees. Записать значения со слотом/датой, не хардкодить их как постоянные.
- [ ] Найти проверенный способ получить obligation, включая существующий, setup user metadata/ATA/obligation, refresh reserve/obligation, deposit, borrow, repay, withdraw. Проверить комбинированные builders и порядок setup/lending/cleanup instructions. Уточнить тип USDC, который приходит на token account пользователя.
- [ ] Скрипт scripts/poc/kamino.ts (либо эквивалент): quote + build + serialize + локальная simulate/execute, если доступно; сохранить реальные логи, balance delta, debt delta. Offline режим не должен зависеть от HTTP SDK metadata bootstrap.
P1.2 Phoenix
- [ ] Проверить точную market metadata SOL perpetual, поддерживаемый collateral mint, decimals, margin requirements, order lot/tick sizes, fees, funding и доступный collateral deposit path. Если USDC Kamino не совпадает с collateral Phoenix, установить официальный способ конвертации, дополнительные расходы и ограничения; не подставлять произвольный swap в критический путь.
- [ ] Определить создание trader, subaccount isolation, deposit, open long/short, close reduce-only, withdraw доступной маржи, чтение fills/position/risk. Проверить, возможна ли операция без API-auth или через допустимый documented route; не обходить auth.
- [ ] Скрипт scripts/poc/phoenix.ts: build, serialize, локальная simulation/execute на fixture. Для интеграционных тестов подготовить funded local wallet, USDC, рынок с встречной ликвидностью. Если нет исполняемых binaries/fixtures или лицензии/разрешения — явно PARTIAL/BLOCKED. Не копировать тестовые значения в live режим.
P1.3 Совместимость и атомарность
- [ ] Составить список нужных account metas, signer authority, program IDs, instructions, dependencies. Проверить единый тип инструкции, порядок setup/refresh/deposit/borrow/depositMargin/order/cleanup. Не терять writable/signers при адаптации.
- [ ] Проверить реальный serialized transaction size и compute units через simulation; v0 + существующие допустимые ALT при необходимости. Проверить поддержку формата сетью/кошельком; не полагаться на новые версии Solana transaction без подтверждения. Не удалять необходимые refresh/setup для экономии байтов.
- [ ] Если нужно, подготовить ATA, obligation, trader и ALT отдельным setup-шагом. Затем пытаться объединить borrow → margin deposit → bounded order. Депозит SPYx можно сделать предварительно. Это все еще полезный atomic core, но не рекламировать весь setup как одну транзакцию.
- [ ] Проверить rollback при ошибке в последней инструкции. Важно: успешная транзакция не обязательно означает заполненный ордер; IOC может заполниться частично или на ноль. Использовать FOK/min-fill guard только если поддержка действительно доказана. Иначе после исполнения обязательно перечитать fills и position, обработать unused margin/debt; не обещать atomic economic outcome. Не считать signature успехом сделки.
- [ ] Для выхода проверить reduce-only close → withdraw → repay. Доступные средства после исполнения заранее неизвестны; если безопасную сумму невозможно определить внутри той же транзакции, закрывать/подтверждать, потом строить withdraw/repay по факту. Не использовать прогноз PnL как фактический баланс.
Gate P1 — выбрать ровно один честный уровень результата:
A. Joint local execution: обе программы исполнили общий сценарий, подтверждены состояние и rollback. Если opening atomic — показать конкретные логи, число инструкций, размер, compute и fill.
B. Protocol-level execution separately: отдельные реальные локальные тесты, совместный workflow из нескольких транзакций, с восстановлением. Не называть атомарным.
C. Verified builders + demo: реальные SDK instructions удалось собрать, исполнение не подтверждено. Показать технические доказательства отдельно от demo.
D. Offline prototype: интеграция заблокирована; работает только симулятор. Не утверждать, что протоколы интегрированы или доступны.

Если за timebox A недостижим — перейти к B/C/D и не тратить весь оставшийся срок. Приоритет — честная демонстрация с максимально доказанным уровнем. Запиши решения и blockers.
5. P2 — бизнес-логика и risk engine (60–90 мин)
- [ ] Рассчитывать лимит как минимум из protocol headroom, доступной ликвидности с учетом fees/caps, суммы допустимого обеспечения и внутреннего conservative cap. Использовать фактические protocol risk metrics, не упрощать сложные borrow factors в live. Для demo можно использовать прозрачную модель.
- [ ] Пример внутренних policy limits MVP: target LTV 20%, max new borrowing LTV 25%, max perp leverage 2x, один актив и одна позиция. Это искусственные ограничения интерфейса, не параметры Kamino/Phoenix и не гарантии безопасности. Если протокол требует меньшего лимита, применять меньший. Не обходить риск-лимиты протокола. Дать возможность торговать с 1x. Не автодобавлять заемную маржу.
- [ ] Отображать LTV, health/borrow limit, liquidation threshold/price для залога по протокольным данным, отдельно Phoenix margin health/liquidation price при доступности. Для demo single collateral simplified estimated liquidation price = debt / (token quantity × liquidation threshold); при других факторах не использовать это как live значение. Unknown → unavailable.
- [ ] Показывать полный долг с начисленными процентами, ожидаемые комиссии, funding (может быть расходом или доходом), origination fees, network fees; раздельно margin, position notional и equity.
- [ ] Проверять stale quotes, price bound, недостаток SOL на комиссии, отключение сети/кошелька, minimum size, risk limits, недостаток ликвидности. Блокировать opening при неизвестных критических данных. Для закрытия и погашения предусмотреть независимые действия даже если opening disabled; никогда не блокировать recovery внутренним лимитом открытия.
- [ ] Прогноз долга/возврата: repay = min(confirmed attributable debt, confirmed available attributable USDC), округление по протокольным правилам. После частичного погашения показывать residual debt. Не освобождать весь залог при непогашенном долге. Если доступен безопасный partial withdrawal, показывать отдельное действие, иначе удерживать залог до полного погашения. Остаток USDC остается у пользователя.
- [ ] State machine: IDLE → QUOTED → AWAITING_SIGNATURE → COLLATERAL_DEPOSITED → BORROW_CONFIRMED → MARGIN_DEPOSITED → ORDER_SUBMITTED → POSITION_OPEN / PARTIAL_FILL / NO_FILL → CLOSING → CLOSE_CONFIRMED → MARGIN_WITHDRAWN → REPAYING → REPAID / RESIDUAL_DEBT → COLLATERAL_RELEASED. Atomic path может пропускать промежуточные UI состояния, но фактические подтверждения обязательны. Дополнительно RECOVERY_REQUIRED и FAILED (с last confirmed step).
- [ ] Защита от двойного нажатия и повторного займа: one in-flight operation per session, re-read before retries, check signature/status + account state, не автоматически повторять после неопределенного таймаута; отмена подписи не означает rollback ранее подтвержденных транзакций.
Gate P2: unit tests на лимиты, округление, положительный/отрицательный PnL, остаток долга, fees, stale quotes, неизвестные поля, retry/reload, чужой obligation/subaccount.
6. P3 — воспроизводимая demo и интеграционные адаптеры (1–2 часа)
- [ ] Создать deterministic in-memory demo ledger. Fixture portfolio SPYx worth $5,000; loan principal $1,000 (20% LTV); margin $1,000; SOL position $2,000 at 2x; illustrative accrued interest $5. Отдельно показать fees/funding или задать 0 с явной пометкой упрощения.
- [ ] Scenario A: net trade PnL +$200, withdrawable $1,200, repay $1,005, residual debt $0, residual USDC $195, весь залог доступен для возврата после подтверждения.
- [ ] Scenario B: net trade PnL -$300, withdrawable $700, repay $700, residual debt $305, залог остается обремененным. Предусмотреть manual repay из собственных средств в demo.
- [ ] Scenario C: no fill / partial fill; margin deposited but open not filled; кнопка unwind / withdraw / repay неиспользованных средств. При недостатке средств честно показать долг.
- [ ] Scenario D: подпись отменена, транзакция не прошла, подтверждение неизвестно, reload после borrow; восстановить только фактическое состояние. Mock ledger должен менять balances/debt/position последовательно, а не просто проигрывать заранее нарисованную анимацию.
- [ ] Подключить реальные адаптеры ровно на доказанном уровне из P1. Режимы не должны незаметно переключаться. Реальные котировки с timestamp/source; mock с label. Demo reset только в demo.
Gate P3: все четыре сценария проходят автоматически без интернета; реальная интеграция имеет воспроизводимую команду и артефакты либо явно зафиксированный blocker.
P3A — Trade Credit SDK (обязательный deliverable после core workflow, timebox 45–60 мин)
- [ ] Выделить независимый от React и браузерного UI TypeScript-модуль packages/sdk (или src/sdk с чистым публичным entrypoint, если repo не monorepo). Не переписывать существующий рабочий core. Один источник бизнес-логики для dashboard и SDK.
- [ ] Экспортировать типизированные операции getCreditQuote, prepareTrade, prepareCloseAndRepay, getSessionStatus, reconcileSession (локальный API проекта, не предполагать такие имена у внешних SDK). Передавать LendingAdapter, PerpsAdapter, TxEngine, wallet/signer и policy через зависимости. Возвращать инструкции/планы, требуемые подписи, риски, сведения об атомарности, recovery. Не принимать seed/private keys; не отправлять сделки по умолчанию. Запрет mainnet write и ограничения режимов распространяются также на SDK.
- [ ] Сделать минимальный независимый consumer examples/dex-integration с кнопкой Trade with Stocks, quote/review и Close & Repay; повторно использовать SDK, не копировать логику из dashboard. Demo adapter работает офлайн; реальный адаптер использовать только в разрешенной проверенной среде. Не выдавать пример за интеграцию реального стороннего DEX.
- [ ] docs/SDK.md: install/import from repo, публичные типы, короткий runnable example, lifecycle, ошибки, адаптеры, ограничения/лицензии, режимы, политика версий. Проверить сборку/импорт из отдельного consumer и тесты parity UI/SDK. Не публиковать npm-пакет без разрешения; не обещать совместимость с каждым DEX без адаптации и проверки.
Gate P3A: независимый consumer действительно импортирует SDK и выполняет проверяемые demo quote/open/close/repay; состояние и risk checks идентичны основному приложению. Если времени не хватает, экспортировать core entrypoint и CLI-пример вместо второго полноценного интерфейса. Не заявлять published SDK.
P3B — Cross-chain collateral ingress (stretch, максимум 45–60 мин после P3A и базового dashboard P4; иначе roadmap)
- [ ] Проверить официальный xStocks public bridge, контрактные адреса и доступность конкретного маршрута SPYx Ethereum → Solana. Поддержка сети не гарантирует поддержку данного токена/направления. Проверить актуальную документацию, permissions/eligibility, комиссии, лимиты, gas обеих сетей. Не использовать private/internal bridge API без необходимого onboarding и разрешений. Не выдумывать bridge SDK или методы.
- [ ] Реализовать узкий CollateralIngressAdapter (listRoutes, getRouteQuote если доступно, prepareTransfer если доказано, getTransferStatus, reconcileDestination). Разделить состояния SOURCE_READY → BRIDGE_SUBMITTED → IN_TRANSIT → DESTINATION_CONFIRMED → READY_FOR_CREDIT, плюс FAILED/UNKNOWN. Не брать кредит и не открывать позицию до фактического подтверждения канонического destination mint, владельца/ATA, полученной raw суммы и свежей оценки Kamino. Обновить котировку после доставки. Не дублировать переводы при retry/reload, не считать таймаут доказательством отказа. Не отправлять реальные средства.
- [ ] Учесть ERC-20 rebasing, Solana Token-2022 Scaled UI Amount, актуальный multiplier, raw units vs displayed units, поддерживаемый native mint и wrapped ERC-4626 shares. Не использовать wrapped/legacy токен как эквивалент залога без подтверждения issuer + Kamino; unwrap только по официальной поддерживаемой процедуре. Протестировать dividend/split multiplier, mismatched mint/recipient, insufficient gas, stale quote, partial/unknown transfer и повторный вход.
- [ ] Минимальный UI: Collateral source: Solana / Ethereum (preview); допустим официальный deep link на xBridge с инструкцией вернуться и обновить баланс, если прямой builder не подтвержден. Оффлайн пример переходов статуса маркировать DEMO; неподдерживаемые сети и реальные переводы отключены. Для технической проверки использовать разрешенные public metadata/read-only или fixtures. Никаких собственных мостов, relayers, solver, cross-chain loans, pooled collateral, remote liquidation и новых smart contracts.
- [ ] docs/CROSS_CHAIN.md: фактические поддерживаемые маршруты, источники адресов, evidence level (roadmap / demo / read-only discovery / verified local execution), ограничения, стоимость/время только при наличии проверенных данных. Отдельно описать будущий return bridge после полного погашения и освобождения залога; не реализовывать в MVP.
Gate P3B: core, SDK, risk tests и submission не должны пострадать. Если bridge execution не доказан, показать только честный route discovery/preview или оставить roadmap. Ни один неподтвержденный bridge route не открывает реальные сделки.
7. P4 — интерфейс (2–4 часа, не делать торговый Bloomberg)
Визуальный стиль: Apple-like / premium fintech, темный графит, off-white текст, restrained emerald для положительных результатов и красный для рисков, одна акцентная палитра, большие цифры, умеренные скругления, минимум градиентов и анимаций. Responsive 375px+ и desktop. Интерфейс на английском для жюри. Доступность: focus, keyboard, labels, contrast, reduced motion. Не тратить время на платные ассеты.
Экран 1: Landing
- Logo TRADE CREDIT, links App / How it works / GitHub (только настоящий URL).
- Hero: “Your stocks. Your trading power.” Supporting copy: “Use tokenized stocks as collateral to access perpetual markets without selling them upfront.”
- CTA Launch Demo (работает без кошелька), secondary Connect Wallet для разрешенного локального/readonly режима.
- Короткая схема Stocks → Kamino → Phoenix → Close & Repay. Powered by Kamino / Phoenix только как описание интеграции, не партнерство или endorsement. Режим и реальный уровень интеграции видны.
Экран 2: App / Dashboard
- Header: wallet/network, status, demo toggle; network mismatch blocker. 4 KPI cards: collateral value, debt, available trading credit, position equity. Не складывать заемные средства и залог как чистую стоимость.
- Left: Collateral card (SPYx balance wallet/deposited, value, health, borrow APY, available credit); simple explanation.
- Right: Trade ticket (SOL perp, long/short, margin amount, leverage 1x–2x, estimated notional, total costs, slippage/price cap, risk warning, review). Max amount button uses policy limit not whole collateral. Main CTA Review & Trade → summary → Trade with stocks.
- Below: active position, entry/mark price, size, realized/unrealized PnL separately, funding, liquidation risk, debt, estimated close preview; main CTA Close & Repay.
- Transaction drawer: sequential states, whether steps are atomic, wallet signatures required, actual tx IDs if available, failure/recovery action. Demo IDs never link to explorer as real tx.
- Close modal: confirm reduce-only close, explain that repayment amount and collateral withdrawal depend on actual fills and balance. After close show actual repayment, residual USDC or residual debt, manual repay/release if applicable. Two risk cards (Kamino, Phoenix) with separate liquidation warnings.
- Demo controls: profit/loss and reset; clearly labeled; may be compact panel. No mock sliders in live view.
Screen 3: How it works (можно section, не отдельный route)
- Flow, comparison manual vs Trade Credit, transparent risk and current integration level. Links to official protocol docs. No guaranteed savings or claims “one click” when setup/multiple signatures required. Add a compact For builders section with SDK example and actual integration status; optional cross-chain preview only after P3B evidence.
Gate P4: main flows completed through UI, no inert CTA, no lorem ipsum, no fake chart/news/metrics. Test at desktop 1440 and mobile 390. If chart needed, use actual available/demo series with labels; otherwise skip.
8. P5 — безопасность, тестирование и восстановление (60–120 мин)
- [ ] Typecheck, lint, unit tests, production build. Set up minimal CI if repo allows (install frozen lockfile, typecheck, test, build). Review actual dependency audit, do not suppress vulnerabilities indiscriminately.
- [ ] Integration tests for real instructions/fixtures if permitted. Verify minted asset IDs, program IDs, owners, destination ATAs, account metas, allowed network, slippage/limits, signer is user, no unexpected recipients. Never sign arbitrary API-provided tx without validation. Use explicit transaction review, simulate before authorized execution; disable mainnet writes in engine, not merely UI.
- [ ] E2E: demo profit, loss, canceled signature, no fill, partial fill, insufficient collateral, over-limit, stale quote, RPC timeout, duplicate click, reload recovery, residual debt, safe retry. At least happy path and loss path in Playwright. Confirm no secrets embedded in dist.
- [ ] Security scenarios: existing unrelated Phoenix position/USDC; existing Kamino debt; connected account changes midflow; liquidation on either leg; quote changes between signatures; wallet rejection after borrow; partially filled close; failed repayment/withdraw. Never close opposite side/open new position via reduce-only fallback. Do not repay unrelated debt automatically, do not withdraw pooled/other positions' margin. Add explicit session isolation or block incompatible account.
- [ ] If transaction has failed after previous confirmed steps: show exact state and actions Resume, Withdraw unused margin, Repay outstanding loan, as appropriate. Never automatically take a second loan. Confirm by querying chain and balances before presenting success.
- [ ] Risk notice: not audited, no guarantee, variable interest/funding, market/basis/slippage, oracle staleness, protocol risk, weekend price gaps, liquidation of collateral and leveraged position, residual debt. No real-money launch in MVP.
Gate P5: green tests or explicit documented exceptions; no secret leakage; demo repeatable; mode clearly visible; unsupported live operations disabled.
9. P6 — deployment (30–60 мин)
- [ ] Provide npm ci, npm run dev, npm run build, npm run test, npm run typecheck, npm run demo or actual equivalents; scripts in package.json must really run. .env.example contains only placeholders. No paid infra requirement.
- [ ] Deploy static demo only if existing authorized hosting access available, else provide dist + instructions for Vercel/Netlify/Cloudflare Pages or local hosting. SPA fallback; HTTPS; no exposed keys. No real trading service deployment without review/permission.
- [ ] Verify public/demo URL if published, desktop/mobile, hard refresh, direct route, no external dependencies for offline demo. Do not invent URLs.
10. P7 — hackathon package (60–90 мин; reserve time before deadline)
- [ ] README.md in English: problem, solution, architecture, run commands, supported asset/market, modes, verified integration status, screenshots, limitations, security & risk, official sources. Mention no custom protocol/no capital pool; no official affiliation. Include SDK import/example, its verified scope, and cross-chain roadmap/actual status. Add reproducible PoC command and evidence path.
- [ ] docs/SUBMISSION.md: English short pitch, project description, track, tech stack, verified integrations, differentiation vs manual workflow / CEX / Vanna, actual test evidence, roadmap, known limitations. Position Trade Credit as an embeddable credit layer: today our interface, tomorrow compatible DEXs/wallets via SDK. Present cross-chain collateral ingress as an extension, not pooled liquidity or a live integration unless proven. Include actual repo and demo links only. Check actual submission form requirements; user submits.
- [ ] docs/DEMO_SCRIPT.md: 75–90 sec English video script. 0–12s problem; 12–25s SPYx collateral and quoted loan; 25–45s trade opening; 45–65s close and repayment; 65–75s residual debt example; last 15s technical proof/architecture. Explicitly say “local integration” or “simulation” based on actual mode. Do not present fake balances as onchain.
- [ ] Save 3–5 screenshots from running app (desktop landing, dashboard, opening, close/repay, loss case), architecture diagram (Mermaid or SVG), actual logs/fixture evidence for judges. Do not fabricate testnet explorer signatures.
- [ ] docs/INTEGRATION.md final table: feature, status, actual command, observed result, limitation. Separate SDK builder verification, local execution, atomicity, and live execution. A successful build alone is not working onchain integration.
- [ ] Optional monetization: Phoenix Flight builder fees only if terms, account model and eligibility allow. No fees on MVP trades. No projected revenue without clearly labeled assumptions. Do not implement referral/fee collection now.
11. P8 — final acceptance and handoff (30 min)
- [ ] Run clean install/build/test using committed lockfile; list exact commands and pass/fail counts.
- [ ] Demonstrate user with SPYx → quote → trade → close → repay; demonstrate profitable and loss cases. Confirm collateral released only when allowed, residual debt displayed correctly. Repeat without internet in demo.
- [ ] Verify no false claims in UI, README or pitch. Explicitly distinguish confirmed local tx, separate integration tests, builder-only, simulated UI.
- [ ] Provide final summary: repo path, current commit, demo URL (if real), commands, completed stages, test outcomes, integration evidence, remaining blockers, exact remaining manual steps before submission. No “all ready” if P1 blocked.
12. Schedule and cut rules
Timeboxes are planning estimates, not guaranteed. Budget roughly 8–12 focused hours; recalculate from actual time to official deadline. Protect last 90 minutes for packaging and submission. P0/P1 first; if technical proof blocked, continue with truthful offline prototype and document the limitation. P2/P3 before UI. P4 minimum dashboard before marketing pages. P5 essential financial/recovery tests before polish. P6–P8 cannot be postponed past deadline. Drop P3B bridge execution/preview first if core is delayed; next drop chart, animations, extra landing pages, builder fees, extra assets, external proxy, third-party auth before dropping tests or risk disclosures. Preserve small SDK core export and reproducible consumer example where feasible. Never add unsupported new features to compensate for a blocked core.
13. Official technical references (verify current version and permissions)
- Kamino Lending SDK: https://github.com/Kamino-Finance/klend-sdk
- Kamino Lending program: https://github.com/Kamino-Finance/klend
- Kamino borrow markets: https://kamino.com/borrow?debt=%5B%22USDC%22%5D
- Phoenix Perps SDK: https://github.com/Ellipsis-Labs/rise-public
- Phoenix TS SDK README: https://github.com/Ellipsis-Labs/rise-public/blob/master/ts/README.md
- Phoenix Rust / LiteSVM fixture: https://github.com/Ellipsis-Labs/rise-public/blob/master/rust/README.md
- Phoenix protocol docs: https://docs.phoenix.trade/
- Phoenix terms: https://www.phoenix.trade/terms-of-service
- Solana transaction docs: https://solana.com/developers/docs/core/transactions/transaction-structure
- Solana versions: https://solana.com/developers/cookbook/transactions/versions
- xStocks developer docs: https://docs.xstocks.fi/developers
- Official xBridge: https://defi.xstocks.fi/bridge
- xStocks multipliers: https://docs.xstocks.fi/developers/multipliers
- xStocks wrappers: https://docs.xstocks.fi/developers/wrapped-xstocks
- Hackathon official portal: https://hackathons.solana.com/
Start now: inspect repo → create progress log → P0 → P1. Do not only return a written analysis. Implement step by step, with evidence, until the best attainable MVP is ready within the deadline.