/**
 * Live preview markup for the component gallery on the landing page, keyed by doc id
 * (the `.mdx` filename in `src/content/components`). Markup is emitted as plain HTML and
 * upgraded client-side by the gallery's viewport-driven component loaders.
 */
export const componentPreviews: Record<string, string> = {
  accordion: `<c2-accordion style="width:240px;font-size:13px;--c2-details__header--padding-top:8px;--c2-details__header--padding-bottom:8px;--c2-details__header--font-size:14px;--c2-details__content--padding-bottom:8px">
  <c2-details label="Shipping" expanded>Ships in 3–5 days.</c2-details>
  <c2-details label="Returns">Free within 30 days.</c2-details>
</c2-accordion>`,
  'action-bar': `<div style="display:flex;flex-direction:column;justify-content:flex-end;width:300px;height:72px;padding-bottom:8px;box-sizing:border-box">
  <c2-action-bar count="3" style="--c2-action-bar__container--padding:4px 4px 4px 12px;--c2-action-bar__container--gap:8px;--c2-button__container--height:28px;--c2-button__container--font-size:13px"><c2-button>Archive</c2-button><c2-button>Delete</c2-button></c2-action-bar>
</div>`,
  'address-field': `<c2-address-field style="width:232px;--c2-address-field--gap:8px;--c2-address-field--row-gap:8px;--c2-text-field--min-height:30px;--c2-form-field__label--font-size:11px" countries="SG" value='{"country":"SG","line1":"1 Raffles Place","postalCode":"048616"}'></c2-address-field>`,
  'aging-table': `<c2-aging-table style="width:280px;--c2-pivot-table--font-size:10px;--c2-pivot-table__cell--padding:3px 5px;--c2-aging-table__as-of--font-size:10px;--c2-aging-table__as-of--margin:0 0 4px" as-of="2026-11-15" buckets="30" field-labels='{"customer":"Customer"}' data='[{"customer":"Acme","dueDate":"2026-12-05","amount":4200},{"customer":"Acme","dueDate":"2026-10-28","amount":1850},{"customer":"Bluebird","dueDate":"2026-09-25","amount":2400},{"customer":"Bluebird","dueDate":"2026-07-10","amount":780},{"customer":"Contoso","dueDate":"2026-11-20","amount":3100},{"customer":"Contoso","dueDate":"2026-08-25","amount":1240}]'></c2-aging-table>`,
  'allocation-grid': `<c2-allocation-grid row-key="id" capacity="40" style="height:180px;width:100%" rows='[
  {"id":"ada","name":"Ada","allocations":{"2026-11-09":40,"2026-11-16":44,"2026-11-23":32}},
  {"id":"alan","name":"Alan","allocations":{"2026-11-09":24,"2026-11-16":40,"2026-11-23":40}},
  {"id":"grace","name":"Grace","capacity":32,"allocations":{"2026-11-09":32,"2026-11-16":24,"2026-11-23":36}}
]'><c2-table-column field="name" header="Person" width="2fr"></c2-table-column><c2-table-column field="allocations" width="72px" align="end" format="number"></c2-table-column></c2-allocation-grid>`,
  'angle-slider': `<div class="preview-row">
  <c2-angle-slider label="Gradient angle" value="135" style="--c2-angle-slider--size:104px;--c2-angle-slider__value--font-size:18px"></c2-angle-slider>
  <c2-angle-slider label="Volume" mode="arc" max="100" value="64" style="--c2-angle-slider--size:104px;--c2-angle-slider__value--font-size:18px"></c2-angle-slider>
</div>`,
  'app-shell': `<div class="preview-app-shell">
  <c2-app-shell scrolling="main" style="--c2-app-shell--height:120px;--c2-app-shell__navigation--width:76px;--c2-app-shell__navigation--background-color:var(--site-color-surface-container-3);--c2-app-shell__divider--color:var(--site-color-outline-variant)">
    <div slot="header" style="padding:8px 10px;font-size:13px;font-weight:600;border-bottom:1px solid var(--site-color-outline-variant)">Ledgerline</div>
    <div slot="navigation" style="font-size:12px;line-height:1.9;padding-left:2px">Overview<br>Batches<br>Rules</div>
    <div style="padding:8px 10px;font-size:12px;line-height:1.9">Batches</div>
  </c2-app-shell>
</div>`,
  'area-chart': `<c2-area-chart style="width:280px;height:132px;--c2-chart--padding:8px" x-field="t" curve="smooth" fill-opacity="0.22" legend="none" data='[{"t":1,"sessions":420},{"t":2,"sessions":510},{"t":3,"sessions":486},{"t":4,"sessions":623},{"t":5,"sessions":712},{"t":6,"sessions":690},{"t":7,"sessions":804}]'><c2-chart-series field="sessions" label="Sessions"></c2-chart-series></c2-area-chart>`,
  attachment: `<c2-attachment style="width:240px" name="project-brief.pdf" type="PDF" size="2.4 MB" status="uploading" progress="64" removable></c2-attachment>`,
  'audio-player': `<c2-audio-player style="width:260px" src="/web-components/media/voice-note.webm" label="voice note" duration="12" peaks='[0.47,0.93,0.99,0.94,0.61,0.75,0.0,0.0,0.82,0.53,0.44,1.0,0.0,0.4,0.55,0.93,0.3,0.72,0.76,0.91,0.74,0.0,0.66,0.95,0.81,0.85,0.36,0.43,0.68,0.56,0.97,0.96,0.0,0.03,0.54,0.53,0.78,0.57,0.73,0.0,0.44,0.5,0.69,0.67,0.65,0.0,0.0,0.0]'></c2-audio-player>`,
  'audio-visualizer': `<div class="preview-row" style="gap:24px"><c2-audio-visualizer level="0.7"></c2-audio-visualizer><c2-audio-visualizer variant="wave" state="speaking" style="--c2-audio-visualizer__wave--width:90px"></c2-audio-visualizer><c2-audio-visualizer variant="orb" state="speaking" style="--c2-audio-visualizer__orb--size:56px"></c2-audio-visualizer></div>`,
  autocomplete: `<c2-autocomplete style="width:240px" aria-label="Search workspace" placeholder="Search people, files…" suggestions='[{"label":"Ada Lovelace"},{"label":"Product roadmap"}]'></c2-autocomplete>`,
  avatar: `<c2-avatar-group aria-label="Project contributors" style="width:170px;--c2-avatar-group--max-width:170px;--c2-avatar-group--overlap:6px">
  <c2-avatar name="Nguyen Thai Vinh" status="online"></c2-avatar>
  <c2-avatar auto-color name="Elisa Jasmin" initial-count="2"></c2-avatar>
  <c2-avatar auto-color name="Ada Lovelace" initial-count="2"></c2-avatar>
  <c2-avatar name="Grace Hopper" src="/web-components/chat.avif"></c2-avatar>
  <c2-avatar auto-color name="Katherine Johnson" initial-count="2"></c2-avatar>
  <c2-avatar auto-color name="Margaret Hamilton" initial-count="2"></c2-avatar>
</c2-avatar-group>`,
  backdrop: `<c2-backdrop pattern="grid" style="width:260px;height:140px;border-radius:14px;display:grid;place-items:center;--c2-backdrop--size:10px"><strong style="font-size:18px">Ship it</strong></c2-backdrop>`,
  badge: `<div class="preview-row">
  <c2-badge tone="success">Active</c2-badge>
  <c2-badge tone="warning">Pending</c2-badge>
  <c2-badge tone="danger" count="120"></c2-badge>
  <c2-badge dot tone="success" pulse></c2-badge>
</div>`,
  banner: `<c2-banner variant="info" heading="New" message="Dashboards can be shared." dismissible style="width:300px"></c2-banner>`,
  'bar-chart': `<c2-bar-chart style="width:280px;height:132px;--c2-chart--padding:8px" label-field="team" x-type="category" legend="none" data='[{"team":"Core","shipped":18},{"team":"Web","shipped":24},{"team":"Infra","shipped":11},{"team":"Data","shipped":16}]'><c2-chart-series field="shipped" label="Shipped"></c2-chart-series></c2-bar-chart>`,
  'bar-list': `<c2-bar-list style="width:240px" items='[{"label":"Search","value":4620},{"label":"Direct","value":2710},{"label":"Social","value":1530},{"label":"Email","value":1180}]'></c2-bar-list>`,
  barcode: `<div class="preview-row" style="flex-direction:column;gap:8px"><c2-barcode format="ean13" value="400638133393" style="--c2-barcode__module--width:1.5px;--c2-barcode--height:52px"></c2-barcode></div>`,
  'barcode-scanner': `<c2-barcode-scanner style="--c2-barcode-scanner--width:220px;--c2-barcode-scanner__screen--font-size:12px"></c2-barcode-scanner>`,
  beacon: `<div class="preview-row" style="gap:32px">
  <c2-button id="preview-beacon-export">Export</c2-button>
  <c2-button id="preview-beacon-share">Share</c2-button>
  <c2-beacon>
    <c2-tour-step target="#preview-beacon-export" heading="Export to CSV">Download any view as a spreadsheet.</c2-tour-step>
    <c2-tour-step target="#preview-beacon-share" heading="Share a link">Anyone with the link sees a read-only copy.</c2-tour-step>
  </c2-beacon>
</div>`,
  beam: `<div style="position:relative;display:flex;justify-content:space-between;align-items:center;width:260px;height:110px;color:var(--c2-theme--color-on-surface, #18181b);font-size:13px"><span id="preview-beam-a" style="padding:8px 12px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;background:var(--c2-theme--color-surface, #ffffff)">App</span><span id="preview-beam-b" style="padding:8px 12px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;background:var(--c2-theme--color-surface, #ffffff)">API</span><c2-beam from="preview-beam-a" to="preview-beam-b" curvature="24"></c2-beam><c2-beam from="preview-beam-a" to="preview-beam-b" curvature="-24" reverse style="--c2-beam__beam--color-from:#7c3aed;--c2-beam__beam--color-to:#ec4899"></c2-beam></div>`,
  'border-beam': `<div style="position:relative;box-sizing:border-box;width:270px;overflow:hidden;padding:20px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:12px;background:var(--c2-theme--color-surface, #ffffff);color:var(--c2-theme--color-on-surface, #18181b)"><strong style="display:block;margin-bottom:7px;font-size:14px">Workspace overview</strong><span style="color:var(--c2-theme--color-on-surface-variant, #71717a);font-size:12px;line-height:1.45">Review task status and deployment health.</span><c2-border-beam style="--c2-border-beam__beam--width:2px;--c2-border-beam__beam--size:140px;--c2-border-beam__beam--color-from:#3b82f6;--c2-border-beam__beam--color-to:#a5b4fc;--c2-border-beam__beam--opacity:1;--c2-border-beam__beam--filter:drop-shadow(0 0 6px rgba(59, 130, 246, 0.75));--c2-border-beam__beam--duration:4s"></c2-border-beam></div>`,
  'bottom-nav': `<c2-bottom-nav value="home" style="width:300px;max-width:100%;--c2-bottom-nav--position:relative;--c2-bottom-nav--border-radius:14px;--c2-bottom-nav--border-top:none;--c2-bottom-nav--box-shadow:0 0 0 1px var(--c2-theme--color-outline-variant, #e4e4e7)">
  <c2-bottom-nav-item value="home"><c2-phosphor-house slot="icon" weight="fill"></c2-phosphor-house>Home</c2-bottom-nav-item>
  <c2-bottom-nav-item value="search"><c2-phosphor-magnifying-glass slot="icon"></c2-phosphor-magnifying-glass>Search</c2-bottom-nav-item>
  <c2-bottom-nav-item value="inbox" count="4"><c2-phosphor-tray slot="icon"></c2-phosphor-tray>Inbox</c2-bottom-nav-item>
  <c2-bottom-nav-item value="profile" dot><c2-phosphor-user slot="icon"></c2-phosphor-user>Profile</c2-bottom-nav-item>
</c2-bottom-nav>`,
  'boxplot-chart': `<c2-boxplot-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart--font-size:10px;--c2-chart__axis--font-size:9px" label-field="s" data='[{"s":"api","v":[38,52,60,66,70,74,78,82,86,92,98,104,112,124,140,166,240]},{"s":"search","v":[96,130,150,168,180,196,214,230,250,270,276,300,340,440,610]},{"s":"checkout","v":[150,175,195,210,228,240,256,270,284,298,310,334,352,371,396,420,680,905]}]'><c2-chart-series field="v" label="Latency"></c2-chart-series></c2-boxplot-chart>`,
  breadcrumb: `<c2-breadcrumb>
  <c2-link-button href="#">Home</c2-link-button>
  <c2-link-button href="#">Library</c2-link-button>
  <c2-link-button href="#">Data</c2-link-button>
</c2-breadcrumb>`,
  'bubble-chart': `<c2-bubble-chart style="width:280px;height:132px;--c2-chart--padding:8px;--c2-chart__bubble--max-size:34px" aria-label="Life expectancy against GDP per capita, sized by population" x-field="gdp" y-field="life" size-field="pop" label-field="country" series-field="region" x-scale="log" legend="none" bubble-labels="none" data='[{"country":"Nigeria","region":"Africa","gdp":1620,"life":53.6,"pop":224},{"country":"Ethiopia","region":"Africa","gdp":1290,"life":65.6,"pop":127},{"country":"Egypt","region":"Africa","gdp":3510,"life":70.2,"pop":113},{"country":"United States","region":"Americas","gdp":81700,"life":78.4,"pop":335},{"country":"Brazil","region":"Americas","gdp":10040,"life":75.8,"pop":216},{"country":"Mexico","region":"Americas","gdp":13930,"life":75.0,"pop":129},{"country":"Canada","region":"Americas","gdp":53430,"life":81.7,"pop":40},{"country":"China","region":"Asia","gdp":12610,"life":78.6,"pop":1410},{"country":"India","region":"Asia","gdp":2480,"life":72.0,"pop":1429},{"country":"Indonesia","region":"Asia","gdp":4880,"life":71.2,"pop":278},{"country":"Japan","region":"Asia","gdp":33830,"life":84.7,"pop":124},{"country":"Pakistan","region":"Asia","gdp":1370,"life":67.6,"pop":240}]'></c2-bubble-chart>`,
  'bullet-chart': `<c2-bullet-chart style="width:280px;--c2-chart--padding:4px;--c2-chart__row--height:34px;--c2-chart__row--gap:8px" label-field="kpi" target-field="target" bands-field="bands" data='[{"kpi":"Revenue","actual":270,"target":250,"bands":[150,225,300]},{"kpi":"Profit","actual":22.5,"target":27,"bands":[20,25,30]},{"kpi":"Orders","actual":1650,"target":2100,"bands":[1400,2000,2500]}]'><c2-chart-series field="actual" label="Actual"></c2-chart-series></c2-bullet-chart>`,
  'butterfly-chart': `<c2-butterfly-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart__gutter--width:44px" aria-label="Population by age band, men against women" label-field="age" legend="none" data='[{"age":"60+","men":1960,"women":2610},{"age":"40–59","men":2480,"women":2530},{"age":"20–39","men":2950,"women":2880},{"age":"0–19","men":2410,"women":2295}]'><c2-chart-series field="men" label="Men"></c2-chart-series><c2-chart-series field="women" label="Women"></c2-chart-series></c2-butterfly-chart>`,
  button: `<div class="preview-row">
  <c2-button><svg slot="prefix-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"></path></svg>New item</c2-button>
  <c2-button running>Saving…</c2-button>
</div>`,
  'button-group': `<div style="display:grid;gap:12px;justify-items:start">
  <c2-button-group appearance="segmented" value="week">
    <c2-button value="day">Day</c2-button><c2-button value="week">Week</c2-button><c2-button value="month">Month</c2-button>
  </c2-button-group>
  <c2-button-group><c2-button>Save</c2-button><c2-button>Publish</c2-button></c2-button-group>
</div>`,
  'camera-capture': `<c2-camera-capture guide="card" style="--c2-camera-capture--width:220px;--c2-camera-capture__screen--font-size:12px"></c2-camera-capture>`,
  'candlestick-chart': `<c2-candlestick-chart style="width:280px;height:132px;--c2-chart--padding:8px" label-field="date" legend="none" data='[{"date":"M","open":248.3,"close":256.1,"low":248.1,"high":256.6},{"date":"T","open":255.9,"close":254.4,"low":253.6,"high":257.3},{"date":"W","open":255.2,"close":252.3,"low":251,"high":255.7},{"date":"T","open":253.2,"close":256.9,"low":252.4,"high":257.2},{"date":"F","open":254.1,"close":255.5,"low":253.1,"high":257.6}]'></c2-candlestick-chart>`,
  card: `<c2-card style="width:220px">
  <div slot="header" style="font-size:14px;font-weight:600">Card title</div>
  <div style="font-size:12px;line-height:1.5;color:var(--c2-theme--color-on-surface-variant, #71717a)">Supporting text that describes what this card is about.</div>
</c2-card>`,
  'card-input': `<c2-card-input style="width: 260px"></c2-card-input>`,
  carousel: `<c2-carousel label="Preview" loop style="width:260px;--c2-carousel__control--size:28px;--c2-carousel__control--inset:8px">
  <div style="display:grid;place-items:center;height:120px;border-radius:8px;background:linear-gradient(135deg,#0265dc,#7c3aed);color:#fff;font-weight:600">1</div>
  <div style="display:grid;place-items:center;height:120px;border-radius:8px;background:linear-gradient(135deg,#db2777,#ea580c);color:#fff;font-weight:600">2</div>
  <div style="display:grid;place-items:center;height:120px;border-radius:8px;background:linear-gradient(135deg,#0f766e,#16a34a);color:#fff;font-weight:600">3</div>
</c2-carousel>`,
  cascader: `<c2-cascader aria-label="Choose a location" placeholder="Choose a district" options='[{"value":"zhejiang","label":"Zhejiang","children":[{"value":"hangzhou","label":"Hangzhou","children":[{"value":"west-lake","label":"West Lake"},{"value":"xiaoshan","label":"Xiaoshan"}]}]},{"value":"jiangsu","label":"Jiangsu","children":[{"value":"nanjing","label":"Nanjing"}]}]'></c2-cascader>`,
  celebration: `<div class="preview-row" style="flex-direction:column;gap:8px"><c2-celebration trigger="click"><c2-button>Celebrate 🎉</c2-button></c2-celebration><span style="font-size:12px;color:var(--c2-theme--color-on-surface-variant, #71717a)">Press for confetti</span></div>`,
  'change-review': `<c2-change-review style="width:300px;--c2-change-review__hunk--margin:6px 8px" file-name="greet.ts" original="const greet = (name) =>
  'Hello, ' + name
" modified="const greet = (name, loud) =>
  'Hello, ' + name + (loud ? '!' : '')
"></c2-change-review>`,
  'chat-input': `<c2-chat-input style="width:240px" aria-label="Message" placeholder="Ask anything…" value="Can you summarize this?"></c2-chat-input>`,
  'chat-message': `<c2-chat-message style="width:240px;--c2-chat-message__message--max-width:190px">
  <c2-avatar name="Nova AI" initials="AI" slot="avatar" style="--c2-avatar--background:#18181b"></c2-avatar>
  <span slot="title">Nova</span>
  <time slot="header-time">Now</time>
  <div>I found three ways to simplify this flow.</div>
</c2-chat-message>`,
  'chat-history': `<c2-chat-history label="Ride notes" style="width:260px;height:170px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;overflow:hidden;font-size:13px;--c2-chat-message-list__content--gap:10px" items='[{"id":1,"text":"How did the field test go?"},{"id":2,"text":"Both riders found the station on their first try, even with the main entrance closed."},{"id":3,"text":"Did the offline map load?"},{"id":4,"text":"Yes. The labels stayed readable through the tunnel too."}]'></c2-chat-history>`,
  'chat-message-list': `<div style="width:260px;height:170px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;overflow:hidden"><c2-chat-message-list style="height:100%;--c2-chat-message-list__content--padding:10px;--c2-chat-message-list__content--gap:10px">
  <c2-chat-message style="--c2-chat-message--font-size:13px"><c2-avatar name="Nova AI" initials="AI" slot="avatar" style="--c2-avatar--size:24px"></c2-avatar><div>How can I help today?</div></c2-chat-message>
  <c2-chat-message align="right" style="--c2-chat-message--font-size:13px"><div>Summarize my inbox.</div></c2-chat-message>
  <c2-chat-message style="--c2-chat-message--font-size:13px"><c2-avatar name="Nova AI" initials="AI" slot="avatar" style="--c2-avatar--size:24px"></c2-avatar><div>You have three threads waiting.</div></c2-chat-message>
</c2-chat-message-list></div>`,
  checkbox: `<div class="preview-row">
  <c2-checkbox checked></c2-checkbox>
  <c2-checkbox indeterminate></c2-checkbox>
  <c2-checkbox></c2-checkbox>
  <c2-checkbox checked disabled></c2-checkbox>
</div>`,
  'checkbox-group': `<c2-checkbox-group value="email;push" style="width:200px">
  <span slot="label">Notify me by</span>
  <c2-checkbox value="email">Email</c2-checkbox>
  <c2-checkbox value="sms">SMS</c2-checkbox>
  <c2-checkbox value="push">Push</c2-checkbox>
</c2-checkbox-group>`,
  chip: `<div class="preview-row">
  <c2-chip selectable selected>Open</c2-chip>
  <c2-chip selectable>Closed</c2-chip>
  <c2-chip removable>Status: Active</c2-chip>
</div>`,
  'chip-group': `<c2-chip-group style="width: 220px" aria-label="Topics">
  <c2-chip>Design</c2-chip>
  <c2-chip>Engineering</c2-chip>
  <c2-chip>Product</c2-chip>
  <c2-chip>Marketing</c2-chip>
</c2-chip-group>`,
  'choice-matrix': `<c2-choice-matrix style="width:250px;--c2-choice-matrix__cell--padding:6px 8px" columns='[{"value":"r","label":"Read"},{"value":"w","label":"Write"}]' rows='[{"value":"code","label":"Code"},{"value":"issues","label":"Issues"},{"value":"wiki","label":"Wiki"}]' value='{"code":["r","w"],"issues":["r"]}'></c2-choice-matrix>`,
  'chord-chart': `<c2-chord-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart__arc--width:8px;--c2-chart--font-size:10px" aria-label="Transfers between currency wallets" data='[{"source":"EUR","target":"USD","value":42},{"source":"EUR","target":"GBP","value":18},{"source":"USD","target":"EUR","value":32},{"source":"USD","target":"JPY","value":15},{"source":"GBP","target":"EUR","value":21},{"source":"GBP","target":"USD","value":15},{"source":"JPY","target":"USD","value":10}]'></c2-chord-chart>`,
  citation: `<p style="margin:0;max-width:260px;font-size:13px;line-height:1.6;color:var(--c2-theme--color-on-surface, #18181b)">Lit renders on the server, then hydrates<c2-citation index="1" href="https://lit.dev/docs/ssr/overview/" source-title="Server-side rendering – Lit"></c2-citation> in the browser<c2-citation index="2" href="https://developer.chrome.com/docs/css-ui/declarative-shadow-dom" source-title="Declarative Shadow DOM"></c2-citation>.</p>`,
  'citation-list': `<c2-citation-list sources='[{"index":1,"href":"https://lit.dev/docs/ssr/overview/","title":"Server-side rendering – Lit"},{"index":2,"href":"https://developer.chrome.com/docs/css-ui/declarative-shadow-dom","title":"Declarative Shadow DOM","site":"Chrome for Developers"},{"index":3,"href":"https://developer.mozilla.org/docs/Web/API/Web_components","title":"Web Components","site":"MDN"}]'></c2-citation-list>`,
  'code-editor': `<c2-code-editor style="width:300px;--c2-code-editor--min-height:132px;--c2-code-editor--font-size:12px" language="javascript" line-numbers aria-label="Example editor" value="const greet = (name) =>
  \`hello \${name}\`

// editable, highlighted
greet('world')"></c2-code-editor>`,
  'code-viewer': `<c2-code-viewer style="width:240px" language="ts" line-numbers code="const greet = (name: string) =>\n  \`Hello, \${name}!\`"></c2-code-viewer>`,
  'color-area': `<c2-color-area hue="210" saturation="0.8" value="0.9" style="--c2-color-area--width:200px;--c2-color-area--height:112px"></c2-color-area>`,
  'color-select': `<div class="preview-row">
  <c2-color-select color="#2563eb"></c2-color-select>
  <c2-color-select color="#ff726b"></c2-color-select>
  <c2-color-select color="#efc94c"></c2-color-select>
  <c2-color-select color="#b280c1"></c2-color-select>
</div>`,
  'color-slider': `<c2-color-slider value="200" style="--c2-color-slider--width:200px"></c2-color-slider>`,
  command: `<c2-command style="width:260px;--c2-command__field--min-height:40px;--c2-command__list--max-height:150px">
  <c2-command-group heading="Suggestions">
    <c2-command-item value="calendar">Calendar</c2-command-item>
    <c2-command-item value="emoji">Search emoji</c2-command-item>
  </c2-command-group>
  <c2-command-group heading="Settings">
    <c2-command-item value="profile">Profile</c2-command-item>
  </c2-command-group>
</c2-command>`,
  'comment-thread': `<c2-comment-thread style="width: 280px; font-size: 13px" comments='[{"id":1,"author":{"name":"Ana Diaz"},"body":"Should this be a token?","time":"2026-10-27T08:00:00Z"},{"id":2,"author":{"name":"Ben Ito"},"body":"@Ana yes, radius-md.","time":"2026-10-27T09:00:00Z"}]'></c2-comment-thread>`,
  'comparison-bar': `<c2-comparison-bar start-value="22.43" end-value="77.57" start-label="Bid" end-label="Ask" show-value style="width:240px"></c2-comparison-bar>`,
  'condensing-page-header': `<div style="width:260px;height:150px;overflow:auto;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;background:var(--c2-theme--color-surface, #ffffff)">
  <c2-condensing-page-header large-title style="--c2-page-header--padding-top:8px;--c2-page-header--padding-right:12px;--c2-page-header--padding-bottom:4px;--c2-page-header--padding-left:12px;--c2-page-header--background-color:var(--c2-theme--color-surface, #ffffff);--c2-page-header__title__large--font-size:24px;--c2-page-header__condensed--height:40px">
    <h3 style="margin:0">Payouts</h3>
  </c2-condensing-page-header>
  <div style="padding:0 12px 12px;font-size:13px;line-height:2.2">October supplier run<br />Contractors<br />Refunds<br />Payroll top-up<br />September supplier run</div>
</div>`,
  'confirm-dialog': `<div class="preview-row">
  <c2-button onclick="this.nextElementSibling.show()" style="--c2-button__container--background-color:#dc2626;--c2-button__container__hover--background-color:#b91c1c">Delete project</c2-button>
  <c2-confirm-dialog destructive heading="Delete project?" message="This cannot be undone." confirm-label="Delete"></c2-confirm-dialog>
</div>`,
  'context-menu': `<c2-context-menu>
  <div style="display:grid;place-items:center;width:200px;height:96px;border:1px dashed var(--c2-theme--color-outline, #a1a1aa);border-radius:8px;color:var(--c2-theme--color-on-surface-variant, #71717a);font-size:13px">Right-click me</div>
  <c2-menu slot="menu" aria-label="Canvas">
    <c2-menu-item value="zoom-in">Zoom in</c2-menu-item>
    <c2-menu-item value="zoom-out">Zoom out</c2-menu-item>
    <hr />
    <c2-menu-item value="reset">Reset view</c2-menu-item>
  </c2-menu>
</c2-context-menu>`,
  'copy-button': `<div class="preview-row">
  <c2-copy-button reveal="always" value="npx -y @c2n/mcp"></c2-copy-button>
  <c2-copy-button reveal="always" value="14 Rue de Rivoli, 75001 Paris" style="--c2-copy-button__container--border: 1px solid var(--c2-theme--color-outline, #bcbcc6); --c2-copy-button__container__hover--background-color: var(--c2-theme--color-surface-container, #f4f4f5)">Copy</c2-copy-button>
</div>`,
  countdown: `<c2-countdown units="hours minutes seconds" duration="7384" style="--c2-countdown__segment--min-width:56px;--c2-countdown__value--font-size:26px"></c2-countdown>`,
  'cron-editor': `<c2-cron-editor style="width:320px" start="2026-11-16" value="30 9 * * 1-5" preview-count="0"></c2-cron-editor>`,
  dashboard: `<c2-dashboard columns="1fr 1fr" rows="1fr 1fr" style="width:260px;height:150px;--c2-dashboard--gap:6px;--c2-dashboard--padding:6px;--c2-dashboard--background:var(--c2-theme--color-surface-container);--c2-dashboard--border-radius:10px;--c2-dash-card--background:var(--c2-theme--color-surface);--c2-dash-card--border:var(--c2-theme--border);--c2-dash-card--border-radius:6px;--c2-dash-card__header--font-size:11px;--c2-dash-card__header--min-height:0;--c2-dash-card__header--padding-block:6px;--c2-dash-card__header--padding-inline:8px">
  <c2-dash-card col="1" row="1" row-span="2"><span slot="header">Watchlist</span></c2-dash-card>
  <c2-dash-card col="2" row="1"><span slot="header">Price</span></c2-dash-card>
  <c2-dash-card col="2" row="2"><span slot="header">Orders</span></c2-dash-card>
</c2-dashboard>`,
  'date-fields': `<c2-date-fields value="1984-03-07" aria-label="Date of birth"></c2-date-fields>`,
  'date-input': `<c2-date-input value="2026-09-15" aria-label="Due date" style="width:220px"></c2-date-input>`,
  'date-selector': `<c2-date-selector months="1" from="2026-09-10" to="2026-09-15" locale="en-US" style="--c2-date-selector__day--size:30px;--c2-date-selector--min-width:0px;--c2-date-selector--padding:10px;--c2-date-selector--box-shadow:none"></c2-date-selector>`,
  'date-strip': `<c2-date-strip value="2026-10-14" start="2026-10-12" markers='["2026-10-13","2026-10-16"]' style="width:250px;--c2-date-strip__day--min-width:30px;--c2-date-strip__date--font-size:14px"></c2-date-strip>`,
  'date-time-picker': `<c2-date-time-picker value="2026-10-14T09:30" time-zone="Europe/Paris" aria-label="Meeting" style="width:232px;--c2-date-time-picker--font-size:12px"></c2-date-time-picker>`,
  delta: `<div class="preview-row"><c2-delta type="percent" maximum-fraction-digits="1" value="0.124"><span slot="comparison">vs last month</span></c2-delta><c2-delta type="unit" unit="millisecond" better="lower" value="-42"></c2-delta></div>`,
  'depth-chart': `<c2-depth-chart style="width:280px;height:132px;--c2-chart--padding:6px" axes="x" grid="none" range="0.004" bids='[[67410.5,0.6],[67402,1.4],[67390,0.9],[67371,2.2],[67352,1.1],[67330,3.6],[67300,6.8],[67276,1.9],[67250,2.4]]' asks='[[67414.5,0.4],[67421,1.2],[67433,0.8],[67450,2.9],[67468,1.3],[67490,1.7],[67500,5.2],[67531,2.1],[67575,2.6]]'></c2-depth-chart>`,
  'description-list': `<c2-description-list aria-label="Customer" style="width:280px;--c2-description-list__grid--min-column-width:120px;--c2-description-list__grid--columns:2"><c2-description-item label="Name">Ada Lovelace</c2-description-item><c2-description-item label="Plan">Business</c2-description-item><c2-description-item label="Email">ada@example.com</c2-description-item><c2-description-item label="Phone"></c2-description-item></c2-description-list>`,
  details: `<c2-details expanded style="width:240px" label="Shipping">
  <div style="font-size:12px;line-height:1.5;color:var(--c2-theme--color-on-surface-variant, #52525b)">Delivered in 3–5 business days. Free over $50.</div>
</c2-details>`,
  'device-frame': `<div class="preview-row" style="align-items:flex-end"><c2-device-frame url="example.com" style="width:180px"><div style="padding:14px 12px;color:var(--c2-theme--color-on-surface, #18181b);font-size:12px">Your product</div></c2-device-frame><c2-device-frame device="phone" style="--c2-device-frame__phone--width:60px;--c2-device-frame__bezel--width:4px;--c2-device-frame__phone--border-radius:12px"><div style="height:100%;background:var(--c2-theme--color-primary-container, #edf1fe)"></div></c2-device-frame></div>`,
  'diff-viewer': `<c2-diff-viewer style="width:300px" original="name: shop
item: .card
price: .price
" modified="name: shop
item: article.product
price: .price
"></c2-diff-viewer>`,
  'distribution-bar': `<c2-distribution-bar style="width:260px" label="Languages" items='[{"label":"TypeScript","value":820},{"label":"SCSS","value":120},{"label":"Astro","value":50},{"label":"Shell","value":10}]'></c2-distribution-bar>`,
  'document-checklist': `<c2-document-checklist style="--c2-document-checklist--width:280px;--c2-document-checklist__header--padding:8px 10px;--c2-document-checklist__row--padding:8px 10px;--c2-document-checklist__row--gap:8px;--c2-document-checklist__label--font-size:12px;--c2-document-checklist__summary--font-size:12px;--c2-document-checklist__icon--size:16px;--c2-button__container--height:26px" today="2026-11-15" aria-label="Documents" requirements='[{"id":"id","label":"Passport","status":"approved"}]'></c2-document-checklist>`,
  'duration-input': `<div class="preview-row" style="flex-direction:column;gap:10px">
  <c2-duration-input aria-label="Estimate" value="5400" style="width:200px"></c2-duration-input>
  <c2-duration-input aria-label="Time spent" format="long" value="9000" style="width:200px"></c2-duration-input>
</div>`,
  'editable-avatar': `<div class="preview-row" style="--c2-avatar--size:64px"><c2-editable-avatar name="Elisa Jasmin" src="/web-components/chat.avif"></c2-editable-avatar><c2-editable-avatar auto-color name="Ada Lovelace" initial-count="2"></c2-editable-avatar></div>`,
  'editable-masonry': `<c2-editable-masonry save-layout="false" style="width:260px;color:var(--c2-theme--color-on-surface, #18181b);font-size:12px;--c2-masonry-item__actions--opacity:1;--c2-masonry--gap:6px;--c2-masonry--row-height:9px;--c2-masonry--padding:6px;--c2-masonry--background:var(--c2-theme--color-surface-container, #f4f4f5);--c2-masonry--border-radius:8px;--c2-masonry-item--background:var(--c2-theme--color-surface, #ffffff);--c2-masonry-item--border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);--c2-masonry-item--border-radius:6px;--c2-masonry-item__content--padding:8px">
  <c2-masonry-item item-id="traffic" label="Traffic" rows="5" cols="3">Traffic · 18.4k</c2-masonry-item>
  <c2-masonry-item item-id="orders" label="Orders" rows="5" cols="2">Orders · 142</c2-masonry-item>
</c2-editable-masonry>`,
  'emoji-picker': `<c2-emoji-picker recents="👍;🎉;🚀;❤️;😂;👀;🔥;✨" style="--c2-emoji-picker--width:252px;--c2-emoji-picker--height:168px;--c2-emoji-picker__emoji--size:28px;--c2-emoji-picker__emoji--font-size:18px;--c2-emoji-picker__category--size:26px"></c2-emoji-picker>`,
  'facet-list': `<c2-facet-list label="Status" include="error" style="width:220px" values='[{"value":"info","count":31200},{"value":"warn","count":1840},{"value":"error","count":212}]'></c2-facet-list>`,
  'feather-icons': `<div class="preview-row" style="gap:18px;--c2-feather-icon--size:26px">
  <c2-feather-heart></c2-feather-heart>
  <c2-feather-camera></c2-feather-camera>
  <c2-feather-settings></c2-feather-settings>
  <c2-feather-arrow-right></c2-feather-arrow-right>
</div>`,
  fieldset: `<c2-fieldset legend="Notifications" description="Choose what we email you about." style="width: 240px"><c2-checkbox checked>Mentions</c2-checkbox><c2-checkbox>Weekly digest</c2-checkbox></c2-fieldset>`,
  'file-browser': `<c2-file-browser locale="en-US" folder="q4" selection="single" value="roadmap" style="width:340px;--c2-file-browser--height:190px;--c2-file-browser--narrow-width:9999px;--c2-file-browser__row--height:30px" items='[{"id":"projects","name":"Projects","kind":"folder"},{"id":"q4","name":"Q4 planning","parent":"projects","kind":"folder"},{"id":"assets","name":"Assets","parent":"q4","kind":"folder","modified":"2026-11-03"},{"id":"roadmap","name":"Q4 roadmap.pdf","parent":"q4","kind":"file","size":2400000,"modified":"2026-11-02"},{"id":"budget","name":"Budget 2027.xlsx","parent":"q4","kind":"file","size":318000,"modified":"2026-11-01"},{"id":"mood","name":"Moodboard.png","parent":"q4","kind":"file","size":5100000,"modified":"2026-10-29"}]'></c2-file-browser>`,
  'file-preview': `<c2-file-preview style="width:280px;--c2-file-preview--height:170px;--c2-file-preview__viewer--padding:8px" name="mountains.svg" size="3 KB" src="/web-components/images/image-mountains.svg"></c2-file-preview>`,
  'filter-builder': `<c2-filter-builder compact-below="0" style="width:300px" fields='[{"id":"status","label":"Status","type":"enum","options":[{"value":"todo","label":"To do","color":"#a1a1aa","count":120},{"value":"doing","label":"In progress","color":"#0265dc","count":41},{"value":"review","label":"In review","color":"#d97706","count":9},{"value":"done","label":"Done","color":"#16a34a","count":142}]},{"id":"assignee","label":"Assignee","type":"person","summary":{"one":"person","other":"people"},"options":[{"value":"ana","label":"Ana Ng"},{"value":"ben","label":"Ben Kowalski"},{"value":"carla","label":"Carla Ruiz"}]},{"id":"labels","label":"Labels","type":"multi","options":[{"value":"bug","label":"Bug","color":"#dc2626"},{"value":"feature","label":"Feature","color":"#7c3aed"},{"value":"regression","label":"Regression","color":"#ea580c"}]},{"id":"title","label":"Title","type":"text"},{"id":"estimate","label":"Estimate","type":"number","unit":"pts"},{"id":"due","label":"Due","type":"date"},{"id":"blocked","label":"Blocked","type":"boolean"}]' value='{"op":"and","rules":[{"field":"status","operator":"eq","value":"doing"},{"field":"labels","operator":"has_any","value":["bug","regression"]}]}'></c2-filter-builder>`,
  'float-button': `<div style="contain:layout;position:relative;width:200px;height:110px"><c2-float-button label="Compose" style="--c2-float-button--inset:auto 8px 8px auto;--c2-float-button__label--display:inline;--c2-float-button__button--padding-inline:20px"></c2-float-button></div>`,
  'floating-panel': `<div style="position:relative;width:270px;height:170px;overflow:hidden;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;background:var(--c2-theme--color-surface-container-low, #fafafa)">
  <c2-floating-panel open boundary="parent" no-maximize style="--c2-floating-panel--inset:12px auto auto 12px;--c2-floating-panel--width:170px;--c2-floating-panel--min-width:140px;--c2-floating-panel--min-height:90px;--c2-floating-panel__header--height:32px;--c2-floating-panel__title--font-size:12px;--c2-floating-panel__button--size:24px;--c2-floating-panel__body--padding:8px 10px;--c2-floating-panel__body--font-size:12px"><span slot="title">Layers</span>Hero card<br />Call to action</c2-floating-panel>
  <c2-floating-panel open boundary="parent" no-maximize style="--c2-floating-panel--inset:auto 12px 12px auto;--c2-floating-panel--width:160px;--c2-floating-panel--min-width:140px;--c2-floating-panel--min-height:90px;--c2-floating-panel__header--height:32px;--c2-floating-panel__title--font-size:12px;--c2-floating-panel__button--size:24px;--c2-floating-panel__body--padding:8px 10px;--c2-floating-panel__body--font-size:12px"><span slot="title">Properties</span>X 320 · Y 148</c2-floating-panel>
</div>`,
  flow: `<c2-flow aria-label="Pipeline" style="width:320px;--c2-flow--height:150px;--c2-flow__node--width:96px;--c2-flow__rank--gap:28px" nodes='[{"id":"build","label":"Build","status":"success","meta":"2m"},{"id":"test","label":"Test","status":"running"},{"id":"deploy","label":"Deploy","status":"pending"}]' edges='[{"source":"build","target":"test"},{"source":"test","target":"deploy"}]'></c2-flow>`,
  'flow-editor': `<c2-flow-editor aria-label="Refund" actions-placement="bottom" style="width:320px;--c2-icon-button__state-layer--size:24px;--c2-icon-button__icon--width:14px;--c2-icon-button__icon--height:14px;--c2-flow--height:160px;--c2-flow__node--width:96px;--c2-flow__rank--gap:44px;--c2-flow__marker--display:none" nodes='[{"id":"request","label":"Request"},{"id":"review","label":"Review"},{"id":"pay","label":"Pay"}]' edges='[{"source":"request","target":"review"},{"source":"review","target":"pay","label":"yes"}]'><c2-icon-button slot="actions" aria-label="Add node"><c2-feather-plus></c2-feather-plus></c2-icon-button></c2-flow-editor>`,
  'flow-player': `<div style="width:100%;display:grid;gap:8px"><c2-flow id="preview-flow-player" style="--c2-flow--height:120px;--c2-flow__node--width:90px" aria-label="Request" nodes='[{"id":"web","label":"Web"},{"id":"api","label":"API"}]' edges='[{"source":"web","target":"api"}]' recording='[{"source":"web","target":"api","label":"GET","at":0},{"source":"api","target":"web","kind":"response","label":"200"}]'></c2-flow><c2-flow-player for="preview-flow-player" style="--c2-flow-player__step--min-height:0"></c2-flow-player></div>`,
  flowsheet: `<c2-flowsheet row-key="id" style="height:180px;width:100%" rows='[
  {"id":"hr","measure":"Heart rate","low":60,"high":100,"readings":{"2026-11-14T08:00":82,"2026-11-14T12:00":104}},
  {"id":"k","measure":"Potassium","low":3.5,"high":5.1,"critHigh":6.2,"readings":{"2026-11-14T08:00":4.1,"2026-11-14T12:00":6.4}},
  {"id":"spo2","measure":"SpO₂","low":94,"readings":{"2026-11-14T08:00":97,"2026-11-14T12:00":92}}
]'><c2-table-column field="measure" header="Measure" width="2fr"></c2-table-column><c2-table-column field="readings" width="88px" align="end" reference-range="low,high" critical-range=",critHigh"></c2-table-column></c2-flowsheet>`,
  form: `<c2-form style="width: 260px"><form><c2-form-field label="Email" error-text="Enter an email address, like name@example.com."><c2-text-field name="email" type="email" value="ada@"></c2-text-field></c2-form-field><div><c2-button type="submit">Save</c2-button></div></form></c2-form>`,
  'form-builder': `<c2-form-builder style="width:300px;--c2-form-builder--height:200px" schema='{"type":"object","required":["name"],"properties":{"name":{"type":"string","title":"Full name"},"attend":{"type":"string","title":"How will you attend?","enum":["In person","Online"]}}}'></c2-form-builder>`,
  'form-field': `<c2-form-field style="width: 240px" label="Display name" hint="Shown on your profile." counter><c2-text-field name="displayName" value="Ada Lovelace" maxlength="40"></c2-text-field></c2-form-field>`,
  'format-date': `<div class="preview-row"><c2-format-date date-style="long" date="2026-10-14T15:05:09Z"></c2-format-date><c2-format-date hour="numeric" minute="2-digit" time-zone="Asia/Tokyo" time-zone-name="short" date="2026-10-14T15:05:09Z"></c2-format-date></div>`,
  'format-number': `<div class="preview-row"><c2-format-number type="currency" currency="EUR" value="1234.5"></c2-format-number><c2-format-number notation="compact" value="1284310"></c2-format-number><c2-format-number type="bytes" value="1536000"></c2-format-number></div>`,
  'fx-converter': `<c2-fx-converter style="width: 260px; --c2-fx-converter--padding: 12px; --c2-fx-converter__amount--font-size: 16px; --c2-fx-converter__amount--line-height: 24px" from="EUR" to="USD" amount="100000" rate="1.0842"></c2-fx-converter>`,
  gantt: `<c2-gantt style="width:280px" hide-list today="2026-10-07" aria-label="Sprint">
  <c2-gantt-task task-id="a" start="2026-10-05" end="2026-10-07" progress="1" tone="success">Spec</c2-gantt-task>
  <c2-gantt-task task-id="b" start="2026-10-08" end="2026-10-14" progress="0.4" dependencies="a">Build</c2-gantt-task>
  <c2-gantt-task task-id="c" start="2026-10-15" milestone dependencies="b">Ship</c2-gantt-task>
</c2-gantt>`,
  'gauge-chart': `<c2-gauge-chart style="width:280px;height:132px;--c2-chart--padding:4px" aria-label="Services mix: 26.2%" min="0" max="40" precision="1" value-suffix="%" marks="none" split-number="1" legend="none" label-field="metric" data='[{"metric":"","value":26.23}]'><c2-chart-series field="value" label="Services mix"></c2-chart-series></c2-gauge-chart>`,
  'google-map': `<c2-google-map center="10.7769,106.7009" zoom="13" disable-default-ui style="width:260px;--c2-google-map__container--height:150px"><c2-google-map-marker position="10.7769,106.7009" label="Saigon Opera House"></c2-google-map-marker></c2-google-map>`,
  'group-table': `<c2-group-table row-key="id" group-by="team" style="height:180px;width:100%" rows='[
  {"id":"1","name":"Design review","team":"Design","hours":12},
  {"id":"2","name":"Icon set","team":"Design","hours":14},
  {"id":"3","name":"Component audit","team":"Engineering","hours":18},
  {"id":"4","name":"Accessibility pass","team":"Engineering","hours":9}
]'><c2-table-column field="name" header="Task" width="2fr"></c2-table-column><c2-table-column field="team" header="Team" hidden></c2-table-column><c2-table-column field="hours" header="Hours" width="80px" align="end" format="number" summary="sum"></c2-table-column></c2-group-table>`,
  header: `<c2-header style="width:280px;--c2-header--padding:8px 12px;--c2-header--min-height:48px;--c2-header--gap:16px">
  <strong slot="brand">Northstar</strong>
  <span style="font-size:12px">Markets</span>
  <c2-button slot="actions" style="--c2-button__container--height:30px;--c2-button__container--padding-left:12px;--c2-button__container--padding-right:12px;--c2-button__container--font-size:13px;--c2-button__container--background-color:var(--c2-theme--color-surface-container, #f4f4f5);--c2-button__container--color:var(--c2-theme--color-on-surface, #18181b);--c2-button__container--border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);--c2-button__container__hover--background-color:var(--c2-theme--color-surface-container-low, #fafafa);--c2-button__container__active--background-color:var(--c2-theme--color-surface-container, #f4f4f5)">Sign in</c2-button>
</c2-header>`,
  'heatmap-chart': `<c2-heatmap-chart style="width:280px;height:132px;--c2-chart--padding:8px" aria-label="Daily P&L by trading day" legend="none" layout="calendar" date-field="date" value-field="pnl" weekdays="mon-fri" range="2026-07-01/2026-10-16" scale="diverging" thresholds="[-50, -10, 10, 50]" data='[{"date":"2026-07-01","pnl":15.4},{"date":"2026-07-02","pnl":-1.3},{"date":"2026-07-03","pnl":-13.6},{"date":"2026-07-06","pnl":42.4},{"date":"2026-07-07","pnl":34.9},{"date":"2026-07-08","pnl":36.4},{"date":"2026-07-09","pnl":13.4},{"date":"2026-07-10","pnl":16.7},{"date":"2026-07-13","pnl":-10.3},{"date":"2026-07-14","pnl":58.8},{"date":"2026-07-15","pnl":20.9},{"date":"2026-07-16","pnl":87.7},{"date":"2026-07-17","pnl":59.8},{"date":"2026-07-20","pnl":13.0},{"date":"2026-07-21","pnl":-65.8},{"date":"2026-07-22","pnl":19.8},{"date":"2026-07-23","pnl":-26.1},{"date":"2026-07-24","pnl":23.5},{"date":"2026-07-27","pnl":-40.8},{"date":"2026-07-28","pnl":5.9},{"date":"2026-07-29","pnl":32.8},{"date":"2026-07-30","pnl":-35.6},{"date":"2026-07-31","pnl":1.8},{"date":"2026-08-03","pnl":16.8},{"date":"2026-08-04","pnl":6.6},{"date":"2026-08-05","pnl":-16.5},{"date":"2026-08-06","pnl":43.1},{"date":"2026-08-07","pnl":-46.4},{"date":"2026-08-10","pnl":9.3},{"date":"2026-08-11","pnl":34.6},{"date":"2026-08-12","pnl":-15.6},{"date":"2026-08-13","pnl":16.4},{"date":"2026-08-14","pnl":-14.9},{"date":"2026-08-17","pnl":1.0},{"date":"2026-08-18","pnl":7.1},{"date":"2026-08-19","pnl":9.2},{"date":"2026-08-20","pnl":-13.4},{"date":"2026-08-21","pnl":7.6},{"date":"2026-08-24","pnl":4.3},{"date":"2026-08-25","pnl":21.8},{"date":"2026-08-26","pnl":89.0},{"date":"2026-08-27","pnl":11.8},{"date":"2026-08-28","pnl":-44.4},{"date":"2026-08-31","pnl":-1.7},{"date":"2026-09-01","pnl":31.1},{"date":"2026-09-02","pnl":-13.9},{"date":"2026-09-03","pnl":38.3},{"date":"2026-09-04","pnl":49.4},{"date":"2026-09-07","pnl":111.4},{"date":"2026-09-08","pnl":-50.0},{"date":"2026-09-09","pnl":14.7},{"date":"2026-09-10","pnl":-8.2},{"date":"2026-09-11","pnl":37.4},{"date":"2026-09-14","pnl":-41.8},{"date":"2026-09-15","pnl":45.9},{"date":"2026-09-16","pnl":-22.2},{"date":"2026-09-17","pnl":24.8},{"date":"2026-09-18","pnl":11.3},{"date":"2026-09-21","pnl":29.0},{"date":"2026-09-22","pnl":-27.1},{"date":"2026-09-23","pnl":-7.7},{"date":"2026-09-24","pnl":-92.9},{"date":"2026-09-25","pnl":7.6},{"date":"2026-09-28","pnl":-29.8},{"date":"2026-09-29","pnl":55.8},{"date":"2026-09-30","pnl":29.1},{"date":"2026-10-01","pnl":3.0},{"date":"2026-10-02","pnl":59.5},{"date":"2026-10-05","pnl":44.9},{"date":"2026-10-06","pnl":2.3},{"date":"2026-10-07","pnl":-14.1},{"date":"2026-10-08","pnl":-41.9},{"date":"2026-10-09","pnl":24.0},{"date":"2026-10-12","pnl":16.5},{"date":"2026-10-13","pnl":-5.9},{"date":"2026-10-14","pnl":125.1},{"date":"2026-10-15","pnl":2.4},{"date":"2026-10-16","pnl":55.4}]'></c2-heatmap-chart>`,
  highlight: `<div style="display:grid;gap:6px;font-size:14px;max-width:240px">
  <c2-highlight query="apple">Apple pie and pineapple crumble</c2-highlight>
  <c2-highlight query="the" active-index="1">The fox jumps over the lazy dog</c2-highlight>
</div>`,
  'histogram-chart': `<c2-histogram-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart--font-size:10px;--c2-chart__axis--font-size:9px" aria-label="Latency histogram" bin-width="50" overlay="density" data="[242,344,289,254,307,198,320,299,271,315,331,354,305,272,330,198,391,281,322,385,261,280,313,252,361,204,276,318,313,271,382,377,303,343,231,355,316,345,339,317,298,222,205,231,344,309,266,261,339,294,386,278,242,182,254,320,217,335,334,230]"><c2-chart-series field="value" label="Latency (ms)"></c2-chart-series></c2-histogram-chart>`,
  'hold-button': `<div class="preview-row"><c2-hold-button>Hold to send</c2-hold-button><c2-hold-button duration="1500" style="--c2-button__container--background-color:#b91c1c;--c2-button__container--color:#ffffff;--c2-button__container__hover--background-color:#991b1b;--c2-button__container__active--background-color:#991b1b">Hold to delete</c2-hold-button></div>`,
  'hover-card': `<c2-hover-card open-delay="200"><a slot="trigger" href="#" onclick="return false">@ada</a><strong>Ada Lovelace</strong><div style="color:var(--c2-theme--color-on-surface-variant, #71717a)">Wrote the first published algorithm.</div></c2-hover-card>`,
  'icon-button': `<div class="preview-row">
  <c2-icon-button tooltip="Camera">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
  </c2-icon-button>
  <c2-icon-button tooltip="Favorite">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>
  </c2-icon-button>
  <c2-icon-button tooltip="Settings">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
  </c2-icon-button>
</div>`,
  image: `<div class="preview-row"><c2-image style="--c2-image--width:132px;--c2-image--border-radius:8px" src="/web-components/images/image-mountains.svg" alt="Mountains at sunset" width="800" height="600"></c2-image><c2-image style="--c2-image--width:132px;--c2-image--border-radius:8px" loading="click" src="/web-components/images/image-chart.svg" alt="Chart" width="640" height="480"></c2-image></div>`,
  'image-annotator': `<c2-image-annotator readonly style="width:280px" src="/web-components/images/image-invoice-screen.svg" shapes='[{"id":"a","type":"rect","x":186,"y":138,"w":176,"h":76,"color":"#e11d48","stroke":5},{"id":"b","type":"arrow","x":520,"y":200,"w":-140,"h":-20,"color":"#e11d48","stroke":6},{"id":"c","type":"redact","x":436,"y":96,"w":70,"h":18,"color":"#000000","stroke":4},{"id":"d","type":"number","x":276,"y":246,"w":0,"h":0,"n":1,"color":"#e11d48","stroke":5}]'></c2-image-annotator>`,
  'image-compare': `<c2-image-compare style="width:240px" position="45"><img slot="before" src="/web-components/images/compare-before.svg" alt="Room before" width="800" height="500" /><img slot="after" src="/web-components/images/compare-after.svg" alt="Room after" width="800" height="500" /></c2-image-compare>`,
  'image-cropper': `<c2-image-cropper style="width:240px;--c2-image-cropper__image--max-height:150px;--c2-image-cropper__handle--size:8px" aspect-ratio="1" shape="ellipse" src="/web-components/images/image-mountains.svg" alt="Mountains at sunset"></c2-image-cropper>`,
  'image-uploader': `<c2-image-uploader style="--c2-image-uploader--width:220px;--c2-image-uploader__tile--min-width:70px" multiple max-files="6" aria-label="Photos"><span slot="hint">Up to 6 photos</span></c2-image-uploader>`,
  'import-mapper': `<c2-import-mapper style="width:300px;--c2-import-mapper--padding:10px;--c2-import-mapper--font-size:12px;--c2-import-mapper__cell--padding:4px 8px" view="preview" fields='[{"key":"name","label":"Name"},{"key":"email","label":"Email","type":"email"}]' csv="Full name,E-mail
Ada Lovelace,ada@analytical.io
Grace Hopper,grace(at)navy"></c2-import-mapper>`,
  'in-view': `<c2-in-view style="--c2-in-view__hidden--opacity: 0; --c2-in-view__hidden--transform: translateY(12px)"><div style="padding: 16px 24px; border-radius: 8px; background: var(--c2-theme--color-surface-container, #f4f4f5)">Revealed on scroll</div></c2-in-view>`,
  'index-bar': `<c2-index-bar keys="ABCDEF" keep-url items='[{"id":"preview-ib-a","label":"A"},{"id":"preview-ib-c","label":"C"},{"id":"preview-ib-d","label":"D"},{"id":"preview-ib-f","label":"F"}]'></c2-index-bar>`,
  indicator: `<div class="preview-row">
  <c2-indicator count="3" accessible-label="{count} unread"><c2-button>Inbox</c2-button></c2-indicator>
  <c2-indicator tone="success" position="bottom-end" accessible-label="Online" style="--c2-indicator--offset-x: 14.6%; --c2-indicator--offset-y: 14.6%"><c2-avatar name="Ada Lovelace" initial-count="2"></c2-avatar></c2-indicator>
  <c2-indicator tone="primary" pulse accessible-label="New"><c2-button>Changelog</c2-button></c2-indicator>
</div>`,
  'inline-edit': `<div class="preview-row"><c2-inline-edit label="Page title" value="Q4 launch plan" style="--c2-inline-edit--font-size:16px;--c2-inline-edit--font-weight:600;--c2-inline-edit__edit-icon--opacity:1"></c2-inline-edit></div>`,
  'input-matrix': `<c2-input-matrix label="Quantities" totals="both" style="width:280px;--c2-input-matrix__input--min-width:56px;--c2-input-matrix__input--height:28px" columns='[{"value":"b","label":"Black"},{"value":"s","label":"Sand"}]' rows='[{"value":"s","label":"S"},{"value":"m","label":"M"}]' value='{"s":{"b":12,"s":4},"m":{"b":20,"s":8}}'></c2-input-matrix>`,
  'json-editor': `<c2-json-editor style="width: 280px"   schema='{"type":"object","required":["desk"],"properties":{"desk":{"type":"string"},"size":{"type":"integer","minimum":1}}}'   value='{"desk":"Treasury","size":25}' ></c2-json-editor>`,
  'json-form': `<c2-json-form style="width: 280px" schema='{"type":"object","required":["email"],"properties":{"email":{"type":"string","format":"email"},"plan":{"type":"string","enum":["Free","Pro"]}}}' value='{"plan":"Pro"}'></c2-json-form>`,
  'json-viewer': `<c2-json-viewer style="width: 100%; --c2-json-viewer--max-height: 180px" data='{"id":"ord_8421","paid":true,"total":129.5,"coupon":null,"items":[{"sku":"KB-01","qty":1}]}'></c2-json-viewer>`,
  kanban: `<c2-kanban editable aria-label="Sprint board" style="--c2-kanban--gap:6px;--c2-kanban-column--width:116px;--c2-kanban-column--padding:5px;--c2-kanban-column--gap:5px;--c2-kanban-column__cards--gap:5px;--c2-kanban-column__card--padding:6px 8px;--c2-kanban-column__card--font-size:11px;--c2-kanban-column__label--font-size:12px;--c2-kanban-column__count--font-size:11px;--c2-kanban-column__empty--padding:8px 4px;--c2-kanban-column__empty--font-size:12px" items='[{"id":"1","column":"todo","title":"Search empty state"},{"id":"2","column":"todo","title":"Date input focus"},{"id":"3","column":"doing","title":"Tree drag handles"}]'><c2-kanban-column column-id="todo" label="To do"></c2-kanban-column><c2-kanban-column column-id="doing" label="Doing" limit="1"></c2-kanban-column></c2-kanban>`,
  kbd: `<div class="preview-row">
  <c2-kbd>⌘</c2-kbd>
  <c2-kbd>K</c2-kbd>
  <c2-kbd>Ctrl + Shift + P</c2-kbd>
  <c2-kbd>Esc</c2-kbd>
</div>`,
  'key-value-editor': `<c2-key-value-editor masked style="width: 100%; --c2-key-value-editor__header--display: none; --c2-key-value-editor__field--height: 28px; --c2-key-value-editor__button--size: 28px; --c2-key-value-editor__field--font-size: 12px" entries='[{"key":"DATABASE_URL","value":"postgres://app@db/app"},{"key":"NODE_ENV","value":"production","masked":false}]'></c2-key-value-editor>`,
  keypad: `<c2-keypad display="pin" length="4" value="12" style="--c2-keypad--width:168px;--c2-keypad__key--height:24px;--c2-keypad__key--font-size:13px;--c2-keypad__key--border-radius:8px;--c2-keypad__keys--gap:4px;--c2-keypad__display--gap:8px;--c2-keypad__dot--size:9px;--c2-keypad__dot--gap:10px"></c2-keypad>`,
  label: `<div class="preview-row">
  <c2-label for="preview-label-input">Email</c2-label>
  <c2-text-field id="preview-label-input" placeholder="you@example.com" style="width:170px"></c2-text-field>
</div>`,
  'line-chart': `<c2-line-chart style="width:280px;height:132px;--c2-chart--padding:8px" x-field="month" data='[{"month":1,"revenue":128,"cost":74},{"month":2,"revenue":141,"cost":79},{"month":3,"revenue":132,"cost":81},{"month":4,"revenue":167,"cost":88},{"month":5,"revenue":183,"cost":92},{"month":6,"revenue":204,"cost":97}]'><c2-chart-series field="revenue" label="Revenue"></c2-chart-series><c2-chart-series field="cost" label="Cost"></c2-chart-series></c2-line-chart>`,
  'link-button': `<div class="preview-row">
  <c2-link-button href="#">Documentation</c2-link-button>
  <c2-link-button href="#" selected>Overview</c2-link-button>
  <c2-link-button href="#">Learn more<svg slot="suffix-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"></path></svg></c2-link-button>
</div>`,
  list: `<c2-list value="design" style="width:200px">
  <h6>Folders</h6>
  <c2-list-item value="inbox">Inbox</c2-list-item>
  <c2-list-item value="design">Design</c2-list-item>
  <hr />
  <c2-list-item value="archive">Archive</c2-list-item>
</c2-list>`,
  'list-item': `<div style="width:200px">
  <c2-list-item selected>Selected item</c2-list-item>
  <c2-list-item>Default item</c2-list-item>
  <c2-list-item disabled>Disabled item</c2-list-item>
</div>`,
  'loading-overlay': `<c2-loading-overlay loading style="width:220px;border-radius:8px"><div style="display:grid;gap:6px;padding:16px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;font-size:13px"><span>Revenue this month</span><strong style="font-size:22px">$48,210</strong></div><span slot="label">Refreshing…</span></c2-loading-overlay>`,
  'log-viewer': `<c2-log-viewer data-log-viewer-demo="preview" wrap aria-label="Store server log" style="height:180px;width:300px"></c2-log-viewer>`,
  'map-chart': `<c2-map-chart style="width:280px;height:132px;--c2-chart--padding:8px" aria-label="Revenue by country" legend="none" region-field="country" value-field="revenue" value-label="Revenue ($M)" data='[{"country":"USA","revenue":4820},{"country":"CAN","revenue":910},{"country":"MEX","revenue":640},{"country":"BRA","revenue":1270},{"country":"ARG","revenue":310},{"country":"CHL","revenue":220},{"country":"COL","revenue":260},{"country":"PER","revenue":140},{"country":"GBR","revenue":1730},{"country":"FRA","revenue":1390},{"country":"DEU","revenue":2210},{"country":"ESP","revenue":780},{"country":"ITA","revenue":870},{"country":"NLD","revenue":690},{"country":"SWE","revenue":420},{"country":"NOR","revenue":360},{"country":"POL","revenue":450},{"country":"IRL","revenue":380},{"country":"PRT","revenue":190},{"country":"CHE","revenue":520},{"country":"AUT","revenue":280},{"country":"BEL","revenue":330},{"country":"DNK","revenue":300},{"country":"FIN","revenue":210},{"country":"TUR","revenue":340},{"country":"ZAF","revenue":290},{"country":"NGA","revenue":120},{"country":"EGY","revenue":160},{"country":"KEN","revenue":70},{"country":"MAR","revenue":90},{"country":"SAU","revenue":610},{"country":"ARE","revenue":540},{"country":"ISR","revenue":330},{"country":"IND","revenue":1460},{"country":"CHN","revenue":2950},{"country":"JPN","revenue":1880},{"country":"KOR","revenue":960},{"country":"IDN","revenue":410},{"country":"VNM","revenue":230},{"country":"THA","revenue":270},{"country":"PHL","revenue":150},{"country":"MYS","revenue":200},{"country":"AUS","revenue":1120},{"country":"NZL","revenue":180}]'></c2-map-chart>`,
  markdown: `<c2-markdown style="width:280px;--c2-markdown--font-size:13px;--c2-markdown--block-gap:6px;--c2-markdown__h2--font-size:16px" value="## Release 1.4

Checkout is **twice as fast**. See the [notes](https://example.com).

- [x] Column pinning
- [ ] Dark charts"></c2-markdown>`,
  marker: `<p style="max-width:240px;margin:0;font-size:15px;line-height:1.8;text-align:center">Deploys are <c2-marker>fully automated</c2-marker>, <c2-marker variant="underline">reviewed</c2-marker> and <c2-marker variant="circle">reversible</c2-marker>.</p>`,
  marquee: `<c2-marquee aria-label="Customers" style="width:260px;--c2-marquee__viewport--fade:32px;--c2-marquee__item--gap:28px"><span style="color:var(--c2-theme--color-on-surface-variant, #71717a);font-size:15px;font-weight:600;white-space:nowrap">◆ Northwind</span><span style="color:var(--c2-theme--color-on-surface-variant, #71717a);font-size:15px;font-weight:600;white-space:nowrap">● Contoso</span><span style="color:var(--c2-theme--color-on-surface-variant, #71717a);font-size:15px;font-weight:600;white-space:nowrap">▲ Fabrikam</span><span style="color:var(--c2-theme--color-on-surface-variant, #71717a);font-size:15px;font-weight:600;white-space:nowrap">■ Tailspin</span><span style="color:var(--c2-theme--color-on-surface-variant, #71717a);font-size:15px;font-weight:600;white-space:nowrap">✦ Litware</span></c2-marquee>`,
  'mask-input': `<div class="preview-row" style="flex-direction:column;gap:8px">
  <c2-mask-input mask="AA99 XXXX XXXX XXXX XXXX XXXX XXX" value="FR763000600001123" aria-label="IBAN" style="width:280px"></c2-mask-input>
  <c2-mask-input mask="99/99" value="12" aria-label="Expiry" style="width:280px"></c2-mask-input>
</div>`,
  masonry: `<c2-masonry style="width:260px;color:var(--c2-theme--color-on-surface, #18181b);font-size:12px;--c2-masonry--gap:6px;--c2-masonry--row-height:9px;--c2-masonry--padding:6px;--c2-masonry--background:var(--c2-theme--color-surface-container, #f4f4f5);--c2-masonry--border-radius:8px;--c2-masonry-item--background:var(--c2-theme--color-surface, #ffffff);--c2-masonry-item--border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);--c2-masonry-item--border-radius:6px;--c2-masonry-item__content--padding:8px">
  <c2-masonry-item item-id="traffic" label="Traffic" rows="5" cols="3">Traffic · 18.4k</c2-masonry-item>
  <c2-masonry-item item-id="orders" label="Orders" rows="5" cols="2">Orders · 142</c2-masonry-item>
</c2-masonry>`,
  'master-detail': `<div style="width:260px;height:130px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;overflow:hidden"><c2-master-detail open breakpoint="0" style="height:100%;font-size:12px;--c2-master-detail__master--width:110px">
  <div slot="master" style="display:grid">
    <span style="padding:8px 10px;background:var(--c2-theme--color-primary-container, #edf1fe);font-weight:600">Ana Ruiz</span>
    <span style="padding:8px 10px">Kenji W.</span>
    <span style="padding:8px 10px">Priya N.</span>
  </div>
  <div slot="detail" style="padding:10px"><strong>Invoice 2041</strong><br>Charged twice for March.</div>
</c2-master-detail></div>`,
  'mat-icon': `<div class="preview-row" style="gap:18px;font-size:26px">
  <c2-mat-icon>home</c2-mat-icon>
  <c2-mat-icon>favorite</c2-mat-icon>
  <c2-mat-icon>settings</c2-mat-icon>
  <c2-mat-icon>search</c2-mat-icon>
</div>`,
  math: `<c2-math style="--c2-math--font-size:1.5em" display value="x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"></c2-math>`,
  'matrix-board': `<c2-matrix-board editable aria-label="Talent review" style="width:280px;--c2-matrix-board--gap:3px;--c2-matrix-board__cell--min-width:60px;--c2-matrix-board__cell--min-height:46px;--c2-matrix-board__cell--padding:3px;--c2-matrix-board__label--font-size:10px;--c2-matrix-board__cell-count--font-size:10px;--c2-kanban-column__header--padding:0 2px;--c2-kanban-column__header--gap:2px;--c2-kanban-column--gap:3px;--c2-kanban-column__cards--gap:3px;--c2-kanban-column__card--padding:3px 5px;--c2-kanban-column__card--font-size:10px" rows='["High","Mid","Low"]' columns='["Low","Mid","High"]' cells='[{"row":"High","column":"High","band":1},{"row":"Mid","column":"Mid","band":3},{"row":"Low","column":"Low","band":5},{"row":"High","column":"Mid","band":2},{"row":"Mid","column":"High","band":2},{"row":"Mid","column":"Low","band":4},{"row":"Low","column":"Mid","band":4},{"row":"High","column":"Low","band":3},{"row":"Low","column":"High","band":3}]' items='[{"id":"1","row":"High","column":"High","title":"Ana"},{"id":"2","row":"Mid","column":"High","title":"Mo"},{"id":"3","row":"Low","column":"Mid","title":"Tom"}]'></c2-matrix-board>`,
  menu: `<c2-menu aria-label="Row actions">
  <c2-button slot="trigger">Actions</c2-button>
  <c2-menu-item value="edit"><c2-feather-edit-2 slot="prefix-icon"></c2-feather-edit-2>Edit</c2-menu-item>
  <c2-menu-item value="duplicate"><c2-feather-copy slot="prefix-icon"></c2-feather-copy>Duplicate</c2-menu-item>
  <hr />
  <c2-menu-item value="delete" destructive><c2-feather-trash-2 slot="prefix-icon"></c2-feather-trash-2>Delete</c2-menu-item>
</c2-menu>`,
  menubar: `<c2-menubar aria-label="Application">
  <c2-menubar-menu label="File"><c2-menu-item value="new">New</c2-menu-item><c2-menu-item value="open">Open…</c2-menu-item></c2-menubar-menu>
  <c2-menubar-menu label="Edit"><c2-menu-item value="undo">Undo</c2-menu-item></c2-menubar-menu>
  <c2-menubar-menu label="View"><c2-menu-item value="zoom">Zoom</c2-menu-item></c2-menubar-menu>
</c2-menubar>`,
  mermaid: `<c2-mermaid style="width:260px;--c2-mermaid--font-size:12px" value="flowchart LR
  Cart --> Pay{Paid?}
  Pay -- yes --> Ship"></c2-mermaid>`,
  meter: `<div class="preview-row" style="flex-direction:column;align-items:stretch;gap:14px;width:220px"><c2-meter value="78" low="70" high="90" optimum="0">Disk</c2-meter><c2-meter max="15" value-text="10.5 of 15 GB" segments='[{"label":"Photos","value":6},{"label":"Docs","value":3},{"label":"Mail","value":1.5}]'>Storage</c2-meter></div>`,
  'mind-map': `<c2-mind-map label="Q3 launch plan" fit-min-zoom="0" style="width:280px;--c2-mind-map--height:170px;--c2-mind-map__grid--gap:14px" data='{"id":"r","label":"Q3 launch","children":[{"id":"m","label":"Marketing","children":[{"id":"m1","label":"Paid ads"},{"id":"m2","label":"SEO"}]},{"id":"e","label":"Engineering","children":[{"id":"e1","label":"Public API"},{"id":"e2","label":"Performance"}]},{"id":"p","label":"Product","children":[{"id":"p1","label":"Pricing"}]},{"id":"s","label":"Support","children":[{"id":"s1","label":"Help center"}]}]}'></c2-mind-map>`,
  'mind-map-editor': `<c2-mind-map-editor label="Team offsite" fit-min-zoom="0" layout="right" style="width:280px;--c2-mind-map--height:170px;--c2-mind-map__grid--gap:14px" data='{"id":"r","label":"Offsite","children":[{"id":"w","label":"Where","children":[{"id":"w1","label":"Lisbon"},{"id":"w2","label":"Lyon"}]},{"id":"n","label":"When"},{"id":"b","label":"Budget"}]}'></c2-mind-map-editor>`,
  modal: `<div class="preview-row">
  <c2-button onclick="this.nextElementSibling.show()">Open modal</c2-button>
  <c2-modal>
    <span slot="title">Invite your team</span>
    <div style="font-size:13px;color:var(--c2-theme--color-on-surface-variant, #71717a)">Share the link with your teammates.</div>
    <c2-button slot="footer" onclick="this.closest('c2-modal').close()">Done</c2-button>
  </c2-modal>
</div>`,
  'money-input': `<c2-money-input value="250000" locale="en-US" currencies="USD;EUR;GBP" aria-label="Payout amount" style="width:220px"></c2-money-input>`,
  'month-picker': `<c2-month-picker value="2026-05" style="--c2-month-picker--width:230px;--c2-month-picker__cell--height:30px;--c2-month-picker--padding:8px;--c2-month-picker__grid--gap:2px"></c2-month-picker>`,
  'month-planner': `<c2-month-planner month="2026-09" locale="en-US" style="width:540px;max-width:none;zoom:0.44;--c2-month-planner--padding:13px;--c2-month-planner--font-size:20px;--c2-month-planner__day--min-height:60px;--c2-month-planner__day--font-size:16px;--c2-month-planner__event--height:23px;--c2-month-planner__event--font-size:16px;--c2-month-planner__navigation--size:40px" events='[{"title":"Vacation","start":"2026-09-10","end":"2026-09-18","color":"#0f766e"},{"title":"Review","start":"2026-09-24"}]'></c2-month-planner>`,
  'native-select': `<c2-native-select aria-label="Country" value="FR" style="width:190px"><option value="US">United States</option><option value="FR">France</option><option value="VN">Vietnam</option></c2-native-select>`,
  'navigation-menu': `<c2-navigation-menu aria-label="Main">
  <c2-navigation-menu-item value="products">
    Products
    <div style="display:grid;gap:2px;width:200px" slot="panel">
      <c2-navigation-menu-link href="#analytics">Analytics<span slot="description">Realtime dashboards</span></c2-navigation-menu-link>
      <c2-navigation-menu-link href="#warehouse">Warehouse<span slot="description">Columnar storage</span></c2-navigation-menu-link>
    </div>
  </c2-navigation-menu-item>
  <c2-navigation-menu-item value="docs" href="#docs">Docs</c2-navigation-menu-item>
  <c2-navigation-menu-item value="pricing" href="#pricing" current>Pricing</c2-navigation-menu-item>
</c2-navigation-menu>`,
  'navigation-progress': `<div style="position:relative;display:grid;gap:4px;width:240px;padding:16px 12px 12px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;font-size:13px"><c2-navigation-progress contained active label="Loading invoices"></c2-navigation-progress><strong>Invoices</strong><span>Loading the next page…</span></div>`,
  notepad: `<c2-notepad label="Groceries" style="width:240px;--c2-notepad__sheet--min-height:150px;--c2-notepad__writing--font-size:16px;--c2-notepad__rule--spacing:24px;--c2-notepad__margin--inset:36px" value="- [x] Oat milk&#10;- [ ] **Sourdough**&#10;remember the ==blue== bag"></c2-notepad>`,
  'notification-center': `<c2-notification-center group-by="none" style="--c2-notification-center--width:250px;--c2-notification-center__item--padding:6px 10px;--c2-notification-center__header--padding:8px 10px 6px" notifications='[{"id":"1","title":"Ana mentioned you","time":"2026-10-27T09:40:00Z","avatar":{"name":"Ana Lima"}}]'></c2-notification-center>`,
  'number-input': `<c2-number-input value="4" min="0" max="12" aria-label="Quantity" style="width:190px"><span slot="suffix">items</span></c2-number-input>`,
  'order-book': `<c2-order-book style="width: 240px; --c2-order-book__header--display: none" depth="2" bids='[[64210.25,0.412],[64209.75,0.18]]' asks='[[64210.75,2.94],[64211.25,1.66]]'></c2-order-book>`,
  'org-chart': `<c2-org-chart style="--c2-org-chart--padding:0;--c2-org-chart__card--width:96px;--c2-org-chart__card--padding:6px;--c2-org-chart__card--gap:6px;--c2-org-chart__avatar--size:22px;--c2-org-chart__label--font-size:11px;--c2-org-chart__label--line-height:14px;--c2-org-chart__description--font-size:10px;--c2-org-chart__description--line-height:12px;--c2-org-chart__level--gap:24px;--c2-org-chart__sibling--gap:6px;--c2-org-chart__toggle--size:14px;--c2-org-chart__toggle--font-size:10px" aria-label="Leadership team" items='[{"id":"ana","label":"Ana Ruiz","description":"CEO","children":[{"id":"li","label":"Li Wei","description":"CTO"},{"id":"maya","label":"Maya Cohen","description":"CFO"},{"id":"omar","label":"Omar Haddad","description":"COO"}]}]'></c2-org-chart>`,
  'otp-input': `<c2-otp-input value="4827" group="3" aria-label="Verification code" style="--c2-otp-input__cell--width:32px;--c2-otp-input__cell--height:38px;--c2-otp-input__cell--font-size:16px;--c2-otp-input--gap:6px"></c2-otp-input>`,
  'overflow-list': `<c2-overflow-list style="width:250px" aria-label="Actions"><c2-button>Edit</c2-button><c2-button>Share</c2-button><c2-button>Move</c2-button><c2-button>Archive</c2-button></c2-overflow-list>`,
  'overlap-chart': `<c2-overlap-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart__region-label--font-size:11px;--c2-chart__set-label--font-size:11px" set-labels="around" legend="none" data='[{"sets":["web"],"size":18420},{"sets":["mobile"],"size":12960},{"sets":["api"],"size":4310},{"sets":["web","mobile"],"size":6880},{"sets":["web","api"],"size":2150},{"sets":["mobile","api"],"size":1020},{"sets":["web","mobile","api"],"size":740}]'><c2-chart-series field="web" label="Web"></c2-chart-series><c2-chart-series field="mobile" label="Mobile"></c2-chart-series><c2-chart-series field="api" label="API"></c2-chart-series></c2-overlap-chart>`,
  overlay: `<div>
  <c2-button commandfor="preview-overlay" command="toggle-popover">Open overlay</c2-button>
  <c2-overlay id="preview-overlay" popover="auto" placement="bottom-start">
    <div class="preview-popover">Anchored overlay content</div>
  </c2-overlay>
</div>`,
  'page-editor': `<c2-page-editor label="Notes" style="width:260px;--c2-page-editor__content--min-height:0;--c2-page-editor__content--font-size:13px;--c2-page-editor__content--padding:4px 8px 4px 24px;--c2-page-editor__heading2--font-size:17px;--c2-page-editor__block--margin-top:2px" value="## Launch plan&#10;&#10;Ship **Friday**, <span data-color=&quot;red&quot;>no slips</span>.&#10;&#10;- [x] Freeze the API&#10;- [ ] Write the docs"></c2-page-editor>`,
  'page-header': `<c2-page-header style="width:260px;--c2-page-header--padding-top:8px;--c2-page-header--padding-right:12px;--c2-page-header--padding-bottom:8px;--c2-page-header--padding-left:12px;--c2-page-header__title--font-size:16px;--c2-page-header--gap:6px">
  <h3 style="margin:0">Payouts</h3>
  <c2-badge slot="title-suffix" tone="warning">3 failed</c2-badge>
  <span slot="description">October · EUR</span>
</c2-page-header>`,
  pagination: `<c2-pagination total-pages="9" page="3" hide-nav-labels></c2-pagination>`,
  'pan-zoom': `<c2-pan-zoom label="Data hall floor plan" controls style="width:280px;--c2-pan-zoom--height:170px;--c2-pan-zoom__button--size:24px;--c2-pan-zoom__controls--inset:auto 8px 8px auto"><img src="/web-components/maps/data-hall.svg" alt="Data hall floor plan" width="640" height="400" /></c2-pan-zoom>`,
  'new-password-field': `<c2-new-password-field placeholder="New password" meter value="Sunrise7!" style="width:220px"></c2-new-password-field>`,
  'password-field': `<c2-password-field placeholder="Password" value="Sunrise7!" style="width:220px"></c2-password-field>`,
  'payment-card': `<c2-payment-card style="--c2-payment-card--width: 240px; --c2-payment-card__face--padding: 14px; --c2-payment-card__number--font-size: 15px; --c2-payment-card__actions--display: none; --c2-payment-card__fields--display: none" label="Marketing · Virtual" holder="Ada Lovelace" last4="4242"></c2-payment-card>`,
  'phone-input': `<c2-phone-input value="+33612345678" style="width:240px"></c2-phone-input>`,
  'phosphor-icons': `<div class="preview-row" style="gap:18px;--c2-phosphor-icon--size:26px">
  <c2-phosphor-heart weight="fill"></c2-phosphor-heart>
  <c2-phosphor-camera></c2-phosphor-camera>
  <c2-phosphor-gear weight="duotone"></c2-phosphor-gear>
  <c2-phosphor-arrow-right weight="bold"></c2-phosphor-arrow-right>
</div>`,
  'pie-chart': `<c2-pie-chart style="width:280px;height:132px;--c2-chart--padding:8px" label-field="channel" inner-radius="0.58" legend="none" data='[{"channel":"Direct","revenue":4200},{"channel":"Search","revenue":3100},{"channel":"Social","revenue":1800},{"channel":"Email","revenue":900}]'><c2-chart-series field="revenue" label="Revenue"></c2-chart-series></c2-pie-chart>`,
  'pivot-table': `<c2-pivot-table style="width:fit-content;--c2-pivot-table--font-size:10px;--c2-pivot-table__cell--padding:3px 6px" rows="region" columns="quarter" heatmap totals="none" values='[{"field":"revenue"}]' data='[{"region":"Europe","quarter":"Q1","revenue":412},{"region":"Europe","quarter":"Q2","revenue":438},{"region":"Europe","quarter":"Q3","revenue":502},{"region":"Americas","quarter":"Q1","revenue":980},{"region":"Americas","quarter":"Q2","revenue":1040},{"region":"Americas","quarter":"Q3","revenue":1120},{"region":"APAC","quarter":"Q1","revenue":298},{"region":"APAC","quarter":"Q2","revenue":305},{"region":"APAC","quarter":"Q3","revenue":341}]'></c2-pivot-table>`,
  popconfirm: `<c2-popconfirm heading="Delete this task?" confirm-label="Delete"><c2-button slot="trigger">Delete task</c2-button>This cannot be undone.</c2-popconfirm>`,
  progress: `<div style="display:grid;grid-template-columns:1fr auto;align-items:center;gap:16px;width:240px">
  <div style="display:grid;gap:12px">
    <c2-progress value="72" show-value>Uploading</c2-progress>
    <c2-progress style="--c2-progress--height:4px"></c2-progress>
  </div>
  <c2-progress variant="circular" value="67" show-value label="Readiness" style="--c2-progress--size:56px;--c2-progress--height:6px"></c2-progress>
</div>`,
  'progress-button': `<div class="preview-row"><c2-progress-button running progress="64">Uploading 64%</c2-progress-button><c2-progress-button result="success">Saved</c2-progress-button></div>`,
  'promo-code-field': `<c2-promo-code-field style="width: 260px" codes='[{"code":"SPRING20","label":"−$12.00"}]' max="2"></c2-promo-code-field>`,
  'pyramid-chart': `<c2-pyramid-chart style="width:280px;height:132px;--c2-chart--padding:4px" label-field="plan" legend="none" data='[{"plan":"Enterprise","accounts":42},{"plan":"Business","accounts":318},{"plan":"Team","accounts":1260},{"plan":"Starter","accounts":4870}]'><c2-chart-series field="accounts" label="Accounts"></c2-chart-series></c2-pyramid-chart>`,
  'qr-code': `<c2-qr-code value="https://github.com/code2nguyen/web-components" size="132" aria-label="Project QR code"></c2-qr-code>`,
  'quantity-picker': `<c2-quantity-picker style="width: 240px" label="Guests"><c2-quantity value="2" singular="adult" plural="adults">Adults</c2-quantity><c2-quantity value="1" singular="child" plural="children">Children</c2-quantity></c2-quantity-picker>`,
  'query-input': `<c2-query-input style="width: 280px" aria-label="Log query" value='service:web -status:>=500 "timed out"'></c2-query-input>`,
  questionnaire: `<c2-questionnaire style="zoom:0.5;width:448px" questions='[{"id":"direction","title":"What should the agent build next?","description":"Choose a direction or describe another task.","options":[{"value":"timeline","label":"Tool call timeline"},{"value":"approvals","label":"Approval checkpoints"},{"value":"handoffs","label":"Sub-agent handoffs"}]},{"id":"updates","title":"What should every progress update include?","type":"multiple","skippable":true,"options":[{"value":"progress","label":"Progress"},{"value":"decisions","label":"Decisions"},{"value":"risks","label":"Risks"}]},{"id":"timing","title":"When should work begin?","options":[{"value":"now","label":"Start now"},{"value":"cycle","label":"Next development cycle"}]}]'></c2-questionnaire>`,
  'quick-time-menu': `<c2-quick-time-menu inline label="Snooze until" style="width:230px;--c2-quick-time-menu__menu--padding:2px;--c2-quick-time-menu__item--min-height:26px;--c2-quick-time-menu__item--font-size:12px;--c2-quick-time-menu__time--font-size:11px" presets='[{"id":"later","label":"Later today","at":"+3h"},{"id":"tomorrow","label":"Tomorrow","at":"tomorrow"},{"id":"week","label":"Next week","at":"next week"}]'></c2-quick-time-menu>`,
  'radar-chart': `<c2-radar-chart style="width:280px;height:132px;--c2-chart--padding:4px" label-field="metric" max="100" points="none" data='[{"metric":"Quality","current":82,"target":90},{"metric":"Speed","current":74,"target":85},{"metric":"Reliability","current":91,"target":88},{"metric":"Efficiency","current":68,"target":80},{"metric":"Coverage","current":77,"target":84}]'><c2-chart-series field="current" label="Current"></c2-chart-series><c2-chart-series field="target" label="Target"></c2-chart-series></c2-radar-chart>`,
  'radial-bar-chart': `<c2-radial-bar-chart style="width:132px;height:132px;--c2-chart--padding:2px;--c2-chart__ring--width:14px;--c2-chart__ring--gap:4px" label-field="ring" max-field="goal" color-field="color" labels="none" data='[{"ring":"Move","value":420,"goal":600,"color":"#fa114f"},{"ring":"Exercise","value":24,"goal":30,"color":"#92e82a"},{"ring":"Stand","value":11,"goal":12,"color":"#1eeaef"}]'><c2-chart-series field="value" label="Today"></c2-chart-series></c2-radial-bar-chart>`,
  radio: `<c2-radio-group value="pro" style="width:200px">
  <c2-radio value="free" label="Free"></c2-radio>
  <c2-radio value="pro" label="Pro"></c2-radio>
  <c2-radio value="team" label="Team" disabled></c2-radio>
</c2-radio-group>`,
  'range-indicator': `<c2-range-indicator style="width:220px" min="40" max="160" value="88" value-text="88 mg/dL" bands='[{"label":"Low","to":70,"tone":"suboptimum"},{"label":"Normal","to":100,"tone":"optimum"},{"label":"High","tone":"critical"}]'>Glucose</c2-range-indicator>`,
  'range-slider': `<c2-range-slider value-start="25" value-end="75" style="width:220px"></c2-range-slider>`,
  rate: `<div class="preview-row"><c2-rate aria-label="Rating" value="3"></c2-rate><c2-rate aria-label="Precise rating" value="4.5" allow-half></c2-rate></div>`,
  'reaction-bar': `<c2-reaction-bar reactions='[{"emoji":"👍","count":4,"reacted":true},{"emoji":"🎉","count":2},{"emoji":"👀","count":1}]'></c2-reaction-bar>`,
  'recent-search-field': `<c2-recent-search-field placeholder="Search issues" recent="label:bug;assignee:me;is:open" style="width:220px"></c2-recent-search-field>`,
  'record-merge': `<c2-record-merge label="Merge contacts" style="width:300px;--c2-choice-matrix__cell--padding:6px 8px" records='[{"id":"a","label":"CRM","values":{"name":"Ada Lovelace","phone":""}},{"id":"b","label":"Web","values":{"name":"A. Lovelace","phone":"+44 20 7946"}}]' fields='[{"key":"name","label":"Name"},{"key":"phone","label":"Phone"}]' value='{"phone":"b"}'></c2-record-merge>`,
  'recurrence-editor': `<c2-recurrence-editor style="width:320px" start="2026-11-16" value="FREQ=WEEKLY;BYDAY=MO,WE,FR" preview-count="0"></c2-recurrence-editor>`,
  'relative-time': `<div class="preview-row"><span>Edited <c2-relative-time date="2026-09-30T14:20:00Z"></c2-relative-time></span><span>Renews <c2-relative-time format="short" date="2027-03-01T00:00:00Z"></c2-relative-time></span></div>`,
  'reorder-list': `<c2-reorder-list editable aria-label="Release queue" style="width:240px;--c2-reorder-list--container-gap:6px">
  <div data-reorder-key="scope" style="padding:8px 12px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:6px;background:var(--c2-theme--color-surface, #ffffff);color:var(--c2-theme--color-on-surface, #18181b);font-size:13px">Confirm scope</div>
  <div data-reorder-key="test" style="padding:8px 12px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:6px;background:var(--c2-theme--color-surface, #ffffff);color:var(--c2-theme--color-on-surface, #18181b);font-size:13px">Run tests</div>
  <div data-reorder-key="build" style="padding:8px 12px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:6px;background:var(--c2-theme--color-surface, #ffffff);color:var(--c2-theme--color-on-surface, #18181b);font-size:13px">Build packages</div>
  <div data-reorder-key="publish" style="padding:8px 12px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:6px;background:var(--c2-theme--color-surface, #ffffff);color:var(--c2-theme--color-on-surface, #18181b);font-size:13px">Publish packages</div>
</c2-reorder-list>`,
  'rich-text-editor': `<c2-rich-text-editor label="Comment" formats="bold italic | link bullet" style="width:260px;--c2-rich-text-editor__content--min-height:44px" value="Ship the **migration guide** with the release."></c2-rich-text-editor>`,
  'sankey-chart': `<c2-sankey-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart__node--width:8px;--c2-chart__node--gap:4px;--c2-chart--font-size:10px" labels="inside" aria-label="Where the revenue went" data='[{"source":"Subscriptions","target":"Revenue","value":84},{"source":"Services","target":"Revenue","value":16},{"source":"Revenue","target":"Gross profit","value":69},{"source":"Revenue","target":"Costs","value":31},{"source":"Gross profit","target":"Expenses","value":52},{"source":"Gross profit","target":"Profit","value":17}]'></c2-sankey-chart>`,
  'save-bar': `<div style="display:flex;flex-direction:column;justify-content:flex-end;width:300px;height:72px;padding-bottom:8px;box-sizing:border-box">
  <c2-save-bar open style="--c2-save-bar--position:relative;--c2-save-bar--inset-bottom:0px;--c2-save-bar__container--padding:4px 4px 4px 12px;--c2-save-bar__container--gap:8px;--c2-save-bar__button--height:28px"></c2-save-bar>
</div>`,
  'scatter-chart': `<c2-scatter-chart style="width:280px;height:132px;--c2-chart--padding:8px" aria-label="Weekly active hours against 90-day retention by plan" x-field="hours" legend="none" symbol-size="7" data='[{"hours":2.5,"starter":33.2},{"hours":4.2,"starter":32.6},{"hours":4.9,"starter":35.9},{"hours":5.7,"starter":34.9},{"hours":7.4,"starter":42.8},{"hours":7.9,"starter":32.1},{"hours":9.1,"starter":44.6},{"hours":10.3,"growth":45.9},{"hours":11.0,"starter":28.8},{"hours":11.5,"growth":51.9},{"hours":12.5,"starter":51.1},{"hours":13.3,"starter":43.9},{"hours":13.7,"growth":62.3},{"hours":13.9,"starter":30.7},{"hours":15.3,"growth":58.7},{"hours":15.4,"starter":33.1},{"hours":16.7,"growth":60.2},{"hours":18.2,"growth":52.2},{"hours":20.5,"growth":70.6},{"hours":21.8,"growth":64.8},{"hours":22.5,"growth":54.1},{"hours":23.4,"scale":81.1},{"hours":23.5,"scale":67.5},{"hours":23.9,"growth":51.4},{"hours":26.1,"growth":60.7},{"hours":26.4,"scale":74.9},{"hours":27.8,"growth":61.5},{"hours":28.0,"scale":74.4},{"hours":28.1,"scale":79.4},{"hours":30.7,"scale":73.3},{"hours":31.1,"scale":75.0},{"hours":33.9,"scale":85.9},{"hours":34.2,"scale":75.1},{"hours":35.7,"scale":72.0},{"hours":38.2,"scale":76.2},{"hours":39.3,"scale":82.7}]'><c2-chart-series field="starter" label="Starter"></c2-chart-series><c2-chart-series field="growth" label="Growth"></c2-chart-series><c2-chart-series field="scale" label="Scale"></c2-chart-series></c2-scatter-chart>`,
  scheduler: `<c2-scheduler hide-header date="2026-11-09" day-start="09:00" day-end="14:00" locale="en-GB" style="width:620px;max-width:none;zoom:0.42;--c2-scheduler__slot--width:88px;font-size:16px" resources='[{"id":"a","label":"Ana Ruiz","color":"#7c3aed"},{"id":"k","label":"Kenji Ono","color":"#0891b2"},{"id":"r","label":"Aurora","color":"#16a34a"}]' events='[{"id":"1","resource":"a","start":"2026-11-09T09:00","end":"2026-11-09T10:30","title":"Kick-off"},{"id":"2","resource":"a","start":"2026-11-09T11:30","end":"2026-11-09T13:30","title":"Design review"},{"id":"3","resource":"k","start":"2026-11-09T09:30","end":"2026-11-09T11:30","title":"Interviews"},{"id":"4","resource":"r","start":"2026-11-09T10:00","end":"2026-11-09T12:30","title":"Board prep"}]'></c2-scheduler>`,
  'schema-tree': `<c2-schema-tree style="width: 100%; --c2-json-viewer--max-height: 180px" schema='{"type":"object","required":["id"],"properties":{"id":{"type":"string","format":"uuid"},"total":{"type":"number","minimum":0},"status":{"enum":["paid","open"]},"customer":{"type":"object","properties":{"email":{"type":"string","format":"email"}}}}}'></c2-schema-tree>`,
  scorecard: `<c2-scorecard label="Interview" style="width:300px;--c2-choice-matrix__cell--padding:6px 8px;--c2-scorecard__summary--padding:8px;--c2-scorecard__total--font-size:16px" columns='[{"value":"1","label":"No"},{"value":"2","label":"Yes"},{"value":"3","label":"Strong"}]' rows='[{"value":"d","label":"Design","weight":2},{"value":"c","label":"Coding"}]' bands='[{"min":75,"label":"Hire","tone":"success"},{"min":0,"label":"No hire","tone":"error"}]' value='{"d":"3","c":"2"}'></c2-scorecard>`,
  'scroll-area': `<c2-scroll-area label="Members" style="--c2-scroll-area--max-height: 110px; width: 200px; font-size: 13px"><p style="margin:0;padding:6px 4px">Member 1</p><p style="margin:0;padding:6px 4px">Member 2</p><p style="margin:0;padding:6px 4px">Member 3</p><p style="margin:0;padding:6px 4px">Member 4</p><p style="margin:0;padding:6px 4px">Member 5</p><p style="margin:0;padding:6px 4px">Member 6</p><p style="margin:0;padding:6px 4px">Member 7</p><p style="margin:0;padding:6px 4px">Member 8</p></c2-scroll-area>`,
  'scroll-progress': `<div style="display:flex;align-items:center;gap:12px"><c2-scroll-progress variant="ring" style="--c2-scroll-progress__ring--size: 44px"><span aria-hidden="true">↑</span></c2-scroll-progress><c2-scroll-progress style="width: 140px; --c2-scroll-progress--thickness: 4px; --c2-scroll-progress__track--color: var(--c2-theme--color-surface-container, #f4f4f5)"></c2-scroll-progress></div>`,
  'search-field': `<c2-search-field placeholder="Search issues" shortcut="/" style="width:220px"></c2-search-field>`,
  'secret-field': `<c2-secret-field label="Secret key" value="acme_live_51HxQ8vLkT2bR9wJmN4pZc7aYe0gDf3s4242" reveal-start="10" style="width:260px"></c2-secret-field>`,
  select: `<c2-select value="FR" placeholder="Select a country" style="width:190px">
  <c2-list-item value="US">United States</c2-list-item>
  <c2-list-item value="CA">Canada</c2-list-item>
  <c2-list-item value="FR">France</c2-list-item>
  <c2-list-item value="VN">Vietnam</c2-list-item>
</c2-select>`,
  'selection-toolbar': `<c2-selection-toolbar style="width: 260px"><p style="margin: 0">Select any words in this sentence.</p><c2-button slot="toolbar">Comment</c2-button></c2-selection-toolbar>`,
  separator: `<div style="display:grid;gap:14px;width:200px;font-size:12px;color:var(--c2-theme--color-on-surface-variant, #71717a)">
  <c2-separator></c2-separator>
  <c2-separator>or</c2-separator>
  <c2-separator style="--c2-separator--style: dashed"></c2-separator>
</div>`,
  'share-sheet': `<c2-button onclick="this.nextElementSibling.show()">Share</c2-button><c2-share-sheet heading="Trip to Lisbon" url="https://example.com/trips/lisbon"></c2-share-sheet>`,
  sheet: `<div class="preview-row">
  <c2-button onclick="this.nextElementSibling.show()">Open sheet</c2-button>
  <c2-sheet>
    <span slot="title">Filters</span>
    <div style="font-size:13px;color:var(--c2-theme--color-on-surface-variant, #71717a)">A panel pinned to the edge of the screen.</div>
    <c2-button slot="footer" onclick="this.closest('c2-sheet').close()">Apply</c2-button>
  </c2-sheet>
</div>`,
  shortcut: `<div class="preview-row">
  <c2-kbd>mod + K</c2-kbd>
  <c2-kbd>G</c2-kbd><c2-kbd>D</c2-kbd>
  <c2-kbd>?</c2-kbd>
</div>`,
  'shortcut-sheet': `<c2-shortcut-sheet inline no-search no-bindings style="width:240px;--c2-shortcut-sheet__group--margin-bottom:0" shortcuts='[{"keys":"mod+k","description":"Search"},{"keys":"g i","description":"Go to inbox"},{"keys":"mod+b","description":"Bold"}]'></c2-shortcut-sheet>`,
  'side-nav': `<div style="position:relative;isolation:isolate;width:240px;height:110px;border:1px solid var(--site-color-outline-variant);border-radius:8px;overflow:hidden">
  <c2-side-nav opened class="preview-side-nav" style="height:100%;--c2-side-nav__open--width:88px;--c2-side-nav--padding-top:10px;--c2-side-nav--padding-right:8px;--c2-side-nav--padding-bottom:10px;--c2-side-nav--padding-left:8px;--c2-side-nav--background-color:var(--site-color-surface-container-3);--c2-side-nav__divider--color:var(--site-color-outline-variant)">
    <div slot="side-nav-content" style="font-size:13px;line-height:1.9;padding-left:4px">Inbox<br>Drafts<br>Sent</div>
    <div style="padding:12px;font-size:13px">Main content</div>
  </c2-side-nav>
</div>`,
  'signature-pad': `<c2-signature-pad label="Signature" readonly style="width:240px;--c2-signature-pad--height:120px" strokes="[[[22,84],[34,54],[44,40],[52,52],[54,76],[58,92],[66,72],[76,54],[84,64],[88,82],[98,74],[110,60],[120,66],[126,80],[138,70],[150,64],[162,74]],[[172,60],[184,82],[194,58],[206,80],[222,66]]]"></c2-signature-pad>`,
  skeleton: `<div style="display:flex;align-items:center;gap:12px;width:220px">
  <c2-skeleton variant="circle"></c2-skeleton>
  <c2-skeleton variant="text" lines="2" style="flex:1"></c2-skeleton>
</div>`,
  'skip-link': `<div class="preview-row"><c2-skip-link class="preview-skip-link"></c2-skip-link></div>`,
  slider: `<div style="display:grid;gap:12px;width:220px">
  <c2-slider value="40"></c2-slider>
  <c2-slider value="60" ticks step="20"></c2-slider>
</div>`,
  'sortable-tree': `<c2-sortable-tree style="width:200px" aria-label="Menu" expanded-items="shop">
  <c2-tree-item value="home" label="Home"></c2-tree-item>
  <c2-tree-item value="shop" label="Shop">
    <c2-tree-item value="new" label="New arrivals"></c2-tree-item>
    <c2-tree-item value="sale" label="Sale"></c2-tree-item>
  </c2-tree-item>
  <c2-tree-item value="about" label="About"></c2-tree-item>
</c2-sortable-tree>`,
  sparkline: `<div class="preview-row"><c2-sparkline style="--c2-chart--width:120px" data="[12, 19, 14, 22, 18, 27, 31]" tone="auto"></c2-sparkline><c2-sparkline style="--c2-chart--width:120px" data="[9, 7, 8, 5, 6, 4, 2]" tone="auto" type="area"></c2-sparkline></div>`,
  spinner: `<div class="preview-row">
  <c2-spinner></c2-spinner>
  <c2-spinner value="65" style="--c2-spinner--size: 32px"></c2-spinner>
  <c2-spinner>Loading…</c2-spinner>
</div>`,
  'speed-dial': `<div style="contain:layout;position:relative;width:200px;height:170px"><c2-speed-dial label="Create" open style="--c2-float-button--inset:auto 8px 8px auto"><c2-float-button-action label="Upload file"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg></c2-float-button-action><c2-float-button-action label="New document"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></c2-float-button-action></c2-speed-dial></div>`,
  'split-button': `<c2-split-button>
  Send
  <c2-menu-item slot="menu" value="schedule">Schedule send</c2-menu-item>
  <c2-menu-item slot="menu" value="archive">Send and archive</c2-menu-item>
</c2-split-button>`,
  'split-panel': `<div style="width:260px;height:130px;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;overflow:hidden"><c2-split-panel position="35" style="height:100%;--c2-split-panel__divider--opacity:1;font-size:12px">
  <div slot="start" style="padding:8px">Inbox</div>
  <div slot="end" style="padding:8px;color:var(--c2-theme--color-on-surface-variant, #71717a)">Message</div>
</c2-split-panel></div>`,
  spreadsheet: `<c2-spreadsheet style="width: 100%" label="Quote" rows="4" columns='[{"label":"Item","width":110},{"label":"Qty","width":56,"format":"number"},{"label":"Total","width":96,"format":"currency"}]' data='[["Design",8,"=B1*120"],["Build",24,"=B2*95"],["Total","=SUM(B1:B2)","=SUM(C1:C2)"]]'></c2-spreadsheet>`,
  stat: `<c2-stat style="width:240px" value="$18.4M" label="Assets under management" tone="positive">
  <span slot="trend" style="color:#15803d;font-size:12px;font-weight:600">+12%</span>
</c2-stat>`,
  'state-timeline': `<c2-state-timeline style="width: 100%; --c2-state-timeline__label--width: 64px; --c2-state-timeline__row--height: 16px; --c2-state-timeline__summary--width: 52px" hide-axis hide-legend aria-label="Service health" end="2026-10-08T12:00:00Z" states='[{"value":"ok","label":"Operational","tone":"success","baseline":true},{"value":"degraded","label":"Degraded","tone":"warning"},{"value":"down","label":"Outage","tone":"danger"},{"value":"maintenance","label":"Maintenance","tone":"primary"}]' series='[{"label":"API","segments":[{"start":"2026-10-08T09:00:00Z","state":"ok"},{"start":"2026-10-08T10:05:00Z","state":"degraded"},{"start":"2026-10-08T10:40:00Z","state":"ok"}]},{"label":"Database","segments":[{"start":"2026-10-08T09:00:00Z","state":"ok"},{"start":"2026-10-08T10:15:00Z","state":"down"},{"start":"2026-10-08T10:35:00Z","state":"degraded"},{"start":"2026-10-08T10:55:00Z","state":"ok"}]},{"label":"Search","segments":[{"start":"2026-10-08T09:00:00Z","state":"ok"},{"start":"2026-10-08T11:20:00Z","state":"maintenance"},{"start":"2026-10-08T11:45:00Z","state":"ok"}]}]'></c2-state-timeline>`,
  'status-light': `<div class="preview-row" style="flex-direction:column;align-items:flex-start;gap:10px">
  <c2-status-light tone="primary" pulse>Building</c2-status-light>
  <c2-status-light tone="success">Live</c2-status-light>
  <c2-status-light tone="warning">Degraded</c2-status-light>
  <c2-status-light tone="danger">Failed</c2-status-light>
</div>`,
  'status-panel': `<c2-status-panel status="success" heading="Workspace ready" description="Everything is set up and ready to use." style="--c2-status-panel__container--min-height:170px;--c2-status-panel__container--padding:20px;--c2-status-panel__container--gap:14px;--c2-status-panel__media--size:48px;--c2-status-panel__media-icon--size:24px;--c2-status-panel__title--font-size:16px;--c2-status-panel__title--line-height:22px"></c2-status-panel>`,
  steps: `<c2-steps style="width:300px;--c2-steps--background:color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 2%, var(--c2-theme--color-surface, #ffffff));--c2-steps--border:1px solid color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 10%, var(--c2-theme--color-surface, #ffffff));--c2-steps--border-radius:8px;--c2-steps--padding-block:2px;--c2-step__row--border-bottom:1px solid color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 8%, var(--c2-theme--color-surface, #ffffff));--c2-step__marker--size:12px;--c2-step__row--padding-block:5px;--c2-step__label--font-size:12px;--c2-step__label--font-weight:400;--c2-step__success--color:color-mix(in srgb, var(--c2-theme--color-on-surface, #18181b) 80%, var(--c2-theme--color-surface, #ffffff))" aria-label="Run trace">
  <c2-step status="success" label="build" trailing="24 s"></c2-step>
  <c2-step label="test">
    <c2-step status="success" label="unit" trailing="8 s"></c2-step>
    <c2-step status="running" label="e2e"></c2-step>
  </c2-step>
  <c2-step status="pending" label="ship"></c2-step>
</c2-steps>`,
  sticky: `<div style="width:220px;height:120px;overflow:auto;border:1px solid var(--c2-theme--color-outline-variant, #e4e4e7);border-radius:8px;font-size:12px">
  <c2-sticky style="--c2-sticky--padding:6px 10px"><strong>Pinned toolbar</strong></c2-sticky>
  <div style="padding:6px 10px">Scroll: the bar stays in view and gains a shadow once content runs beneath it.</div>
  <div style="padding:6px 10px">Second paragraph.</div>
  <div style="padding:6px 10px">Third paragraph.</div>
  <div style="padding:6px 10px">Fourth paragraph.</div>
</div>`,
  'streaming-markdown': `<c2-streaming-markdown style="width:280px;--c2-markdown--font-size:13px;--c2-markdown--block-gap:6px" data-markdown-demo="preview"></c2-streaming-markdown>`,
  'streaming-text': `<c2-streaming-text style="width:260px;font-size:14px;line-height:1.5" data-streaming-text-demo="summary"></c2-streaming-text>`,
  'sunburst-chart': `<c2-sunburst-chart style="width:180px;height:150px;--c2-chart--padding:4px;--c2-chart--font-size:10px" aria-label="Budget by department" label-field="n" value-prefix="$" value-suffix="M" labels="none" data='[{"n":"Engineering","children":[{"n":"Platform","v":2.1},{"n":"Product","v":2},{"n":"Data","v":1}]},{"n":"Sales","children":[{"n":"Field","v":1.6},{"n":"Inside","v":0.9}]},{"n":"Marketing","children":[{"n":"Brand","v":0.9},{"n":"Demand","v":1},{"n":"Events","v":0.3}]},{"n":"Operations","children":[{"n":"Finance","v":0.8},{"n":"People","v":0.7},{"n":"Legal","v":0.4}]}]'><c2-chart-series field="v" label="Budget"></c2-chart-series></c2-sunburst-chart>`,
  'swipe-action': `<c2-swipe-action open="end" style="width:280px;--c2-swipe-action__container--border:1px solid #e4e4e7;--c2-swipe-action__container--border-radius:8px;--c2-swipe-action__actions--padding:0;--c2-swipe-action__actions--gap:0px;--c2-swipe-action__actions--align-items:stretch;--c2-button__container--height:100%;--c2-button__container--border-radius:0px">Quarterly report<c2-button slot="end" style="--c2-button__container--background-color:#d97706">Flag</c2-button><c2-button slot="end" style="--c2-button__container--background-color:#dc2626">Delete</c2-button></c2-swipe-action>`,
  switch: `<div class="preview-row">
  <c2-switch checked></c2-switch>
  <c2-switch></c2-switch>
  <c2-switch checked>Notifications</c2-switch>
</div>`,
  symbols: `<div class="preview-row" style="gap:10px;--c2-symbol--size:84px">
  <c2-symbol-celebration></c2-symbol-celebration>
  <c2-symbol-no-results></c2-symbol-no-results>
  <c2-symbol-payment-success></c2-symbol-payment-success>
</div>`,
  'tab-nav': `<c2-tab-nav aria-label="Repository" style="width:240px">
  <c2-tab href="#code" current>Code</c2-tab>
  <c2-tab href="#issues">Issues</c2-tab>
  <c2-tab href="#settings">Settings</c2-tab>
</c2-tab-nav>`,
  'table-pagination': `<c2-table-pagination total-items="100" page-size="10" page="3" page-size-label="Rows:" style="--c2-pagination--section-gap:12px"></c2-table-pagination>`,
  table: `<c2-table sortable stripe row-key="id" style="height:180px;width:100%" rows='[
  {"id":"1","name":"Ada Lovelace","team":"Analytics","score":128000},
  {"id":"2","name":"Grace Hopper","team":"Compilers","score":96500},
  {"id":"3","name":"Alan Turing","team":"Research","score":87200},
  {"id":"4","name":"Radia Perlman","team":"Networks","score":74800}
]'>
  <c2-table-column field="name" header="Name" width="2fr" sortable></c2-table-column>
  <c2-table-column field="team" header="Team" width="1fr"></c2-table-column>
  <c2-table-column field="score" header="Score" width="90px" align="end" format="number" sortable></c2-table-column>
</c2-table>`,
  'table-of-contents': `<c2-table-of-contents style="width:200px" label="On this page" items='[{"id":"preview-toc-a","label":"Overview","level":1},{"id":"preview-toc-b","label":"Installation","level":1},{"id":"preview-toc-c","label":"With npm","level":2},{"id":"preview-toc-d","label":"Theming","level":1}]'></c2-table-of-contents>`,
  tabs: `<c2-tabs selected-tab="tab2" style="width:280px">
  <c2-tab label="Overview" for="tab1"></c2-tab>
  <c2-tab label="Activity" for="tab2"></c2-tab>
  <c2-tab label="Settings" for="tab3" disabled></c2-tab>
  <div id="tab1" style="padding:8px 0;font-size:13px">Overview panel</div>
  <div id="tab2" style="padding:8px 0;font-size:13px">Activity panel</div>
</c2-tabs>`,
  'tag-input': `<c2-tag-input aria-label="Recipients" placeholder="Add recipients" value="ann@example.com;bob@example.com" style="width:260px"></c2-tag-input>`,
  'task-icons': `<div class="preview-row" style="gap:18px;--c2-task-icon--size:28px;color:#0265dc">
  <c2-task-icon-mail></c2-task-icon-mail>
  <c2-task-icon-run style="color:#ea580c"></c2-task-icon-run>
  <c2-task-icon-cook style="color:#0f766e"></c2-task-icon-cook>
  <c2-task-icon-meditate style="color:#7c3aed"></c2-task-icon-meditate>
</div>`,
  terminal: `<c2-terminal heading="acme-cli" style="width:300px;--c2-terminal--font-size:12px;--c2-terminal--line-height:18px"><span slot="banner">Acme CLI 4.2.0
Type help for commands.</span></c2-terminal>`,
  'text-annotator': `<p style="margin:0;max-width:250px;font-size:13px;line-height:1.9;color:var(--c2-theme--color-on-surface, #18181b)"><c2-text-annotator readonly labels='[{"value":"person","label":"Person"},{"value":"place","label":"Place"},{"value":"thing","label":"Thing"}]' ranges='[{"start":0,"end":12,"label":"person"},{"start":25,"end":40,"label":"person"},{"start":44,"end":50,"label":"place"},{"start":58,"end":75,"label":"thing"}]'>Ada Lovelace worked with Charles Babbage in London on the Analytical Engine.</c2-text-annotator></p>`,
  'text-effect': `<span style="font-size:24px;font-weight:700;letter-spacing:-0.02em">Build <c2-text-effect effect="rotate" words="faster;safer;together" style="--c2-text-effect__text--color:var(--c2-theme--color-primary, #2563eb)"></c2-text-effect></span>`,
  'mention-field': `<c2-mention-field aria-label="Add a task" value="Review @maya" style="width:220px" suggestions='[{"value":"@maya","label":"Maya Chen"},{"value":"@marc","label":"Marc Dubois"}]'></c2-mention-field>`,
  'mention-textarea': `<c2-mention-textarea label="Comment" rows="3" value="Thanks @maya, the new onboarding is live. @marc, can you tell support?" style="width:230px" suggestions='[{"value":"@maya","label":"Maya Chen"},{"value":"@marc","label":"Marc Dubois"}]'></c2-mention-textarea>`,
  'text-field': `<c2-text-field placeholder="Your email" help="We never share it." style="width:220px"></c2-text-field>`,
  textarea: `<c2-textarea label="Message" placeholder="Write a message…" rows="2" style="width:220px"></c2-textarea>`,
  'theme-select': `<div class="preview-row"><c2-theme-select manual></c2-theme-select><c2-theme-select manual show-label style="--c2-theme-select__trigger--border:1px solid var(--c2-theme--color-outline, #bcbcc6);--c2-theme-select__trigger--border-radius:6px"></c2-theme-select><c2-theme-select manual modes="light,dark" style="--c2-theme-select__trigger--border-radius:999px;--c2-theme-select__trigger--background:var(--c2-theme--color-surface-container, #f4f4f5)"></c2-theme-select></div>`,
  'tier-editor': `<c2-tier-editor style="width: 100%; --c2-key-value-editor__field--height: 28px; --c2-key-value-editor__button--size: 28px; --c2-key-value-editor__field--font-size: 12px; --c2-tier-editor__preview--padding: 4px 8px; --c2-tier-editor__preview--font-size: 12px; --c2-tier-editor--from-width: minmax(0, 0.8fr); --c2-tier-editor--bound-width: minmax(0, 1.3fr)" label="Pricing tiers" start="1" step="1" quantity="600" tiers='[{"upTo":1000,"value":0.05},{"upTo":null,"value":0.04}]'></c2-tier-editor>`,
  'time-input': `<c2-time-input value="09:30" aria-label="Meeting time" style="width:160px"></c2-time-input>`,
  'time-range-picker': `<c2-time-range-picker nav from="now-6h" refresh-intervals="10s 30s 1m" refresh-interval="30s"></c2-time-range-picker>`,
  'time-slot-picker': `<c2-time-slot-picker style="width: 260px" time-zone="Europe/Paris" value="2026-11-02T09:30:00+01:00" slots='[{"start":"2026-11-02T09:00:00+01:00"},{"start":"2026-11-02T09:30:00+01:00"},{"start":"2026-11-02T10:00:00+01:00","available":false},{"start":"2026-11-03T11:00:00+01:00"}]'></c2-time-slot-picker>`,
  timeline: `<c2-timeline aria-label="Order history" style="width:240px"><c2-timeline-item label="Order placed" timestamp="Sep 12, 09:14" tone="success"></c2-timeline-item><c2-timeline-item label="Shipped" timestamp="Sep 13, 16:02" tone="primary"></c2-timeline-item><c2-timeline-item label="Out for delivery" timestamp="Expected Sep 15"></c2-timeline-item></c2-timeline>`,
  toast: `<c2-toast variant="success" heading="Changes saved" message="Your work is up to date." style="width:250px"></c2-toast>`,
  'custom-todo-list': `<c2-custom-todo-list heading="This week" readonly style="width:280px;--c2-todo-list__container--padding:14px;--c2-todo-list__container--gap:10px;--c2-todo-list__row--padding:3px 6px;--c2-todo-list__mark--size:22px;--c2-todo-list__ring--size:36px;--c2-todo-list__heading--font-size:15px;--c2-todo-list__label--font-size:13px" tasks='[{"label":"Send the invoice","done":true},{"label":"Renew passport","highlight":"yellow"},{"label":"Call the plumber","dropped":true}]'></c2-custom-todo-list>`,
  'todo-list': `<c2-todo-list heading="This week" readonly style="width:280px;--c2-todo-list__container--padding:14px;--c2-todo-list__container--gap:10px;--c2-todo-list__row--padding:3px 6px;--c2-todo-list__mark--size:22px;--c2-todo-list__ring--size:36px;--c2-todo-list__heading--font-size:15px;--c2-todo-list__label--font-size:13px" tasks='[{"label":"Send the invoice","done":true},{"label":"Renew passport","highlight":"yellow"},{"label":"Call the plumber","dropped":true}]'></c2-todo-list>`,
  toggletip: `<div class="preview-row" style="flex-direction:column;align-items:flex-start;gap:12px"><span style="display:inline-flex;align-items:center;gap:4px;font-size:14px;font-weight:500">VAT number <c2-toggletip label="About the VAT number">Your EU VAT number, starting with the country code.</c2-toggletip></span><span style="display:inline-flex;align-items:center;gap:4px;font-size:14px;font-weight:500">Billing period <c2-toggletip label="About billing periods">Yearly plans cost two months less.</c2-toggletip></span></div>`,
  tooltip: `<c2-button>Hover me<c2-tooltip>Helpful tooltip</c2-tooltip></c2-button>`,
  'totp-code': `<c2-totp-code label="GitHub" secret="JBSWY3DPEHPK3PXP" revealed hide-reveal style="width:220px"></c2-totp-code>`,
  tour: `<div class="preview-row">
  <c2-button id="preview-tour-target">Share</c2-button>
  <c2-tour>
    <c2-button slot="trigger">Take the tour</c2-button>
    <c2-tour-step heading="Welcome">One quick stop shows you around.</c2-tour-step>
    <c2-tour-step target="#preview-tour-target" heading="Share your work">Invite your team or copy a link.</c2-tour-step>
  </c2-tour>
</div>`,
  'trace-waterfall': `<c2-trace-waterfall style="width: 100%; --c2-trace-waterfall__name--width: 140px; --c2-trace-waterfall__row--height: 22px; --c2-trace-waterfall__bar--height: 8px" spans='[{"id":"a","name":"POST /checkout","service":"web","start":0,"duration":842},{"id":"b","parentId":"a","name":"cart.load","service":"cart","start":48,"duration":126},{"id":"c","parentId":"b","name":"SELECT items","service":"postgres","start":56,"duration":71},{"id":"d","parentId":"a","name":"payments.charge","service":"payments","start":182,"duration":512,"status":"error"},{"id":"e","parentId":"a","name":"orders.create","service":"orders","start":702,"duration":118}]'></c2-trace-waterfall>`,
  transcript: `<c2-transcript current-time="2.4" style="width:280px;--c2-transcript--font-size:11px;--c2-transcript--padding:4px;--c2-transcript__group--gap:8px;--c2-transcript__avatar--size:20px;--c2-transcript__time--font-size:10px" speakers='{"ana":{"name":"Ana Ruiz"},"marcus":{"name":"Marcus Lee"}}' segments='[{"speaker":"ana","start":0,"end":2,"text":"Here is the Q3 launch plan."},{"speaker":"marcus","start":2,"end":5,"text":"Works for sales. Any migration path?","words":[{"text":"Works","start":2},{"text":"for","start":2.3},{"text":"sales.","start":2.5},{"text":"Any","start":3},{"text":"migration","start":3.3},{"text":"path?","start":3.8}]}]'></c2-transcript>`,
  tree: `<c2-tree style="width:200px" aria-label="Files" expanded-items="src" value="app">
  <c2-tree-item value="src" label="src">
    <c2-tree-item value="app" label="app.ts"></c2-tree-item>
    <c2-tree-item value="main" label="main.ts"></c2-tree-item>
  </c2-tree-item>
  <c2-tree-item value="readme" label="README.md"></c2-tree-item>
</c2-tree>`,
  'tree-select': `<c2-tree-select aria-label="Owning team" show-path value="platform" style="width: 220px">
  <c2-tree-item value="eng" label="Engineering">
    <c2-tree-item value="platform" label="Platform"></c2-tree-item>
    <c2-tree-item value="frontend" label="Frontend"></c2-tree-item>
  </c2-tree-item>
  <c2-tree-item value="design" label="Design"></c2-tree-item>
</c2-tree-select>`,
  'tree-table': `<c2-tree-table row-key="id" children-field="children" tree-expanded style="height:180px;width:100%" rows='[
  {"id":"eng","name":"Engineering","children":[{"id":"web","name":"Web platform","budget":1820000},{"id":"mobile","name":"Mobile","budget":1160000}]},
  {"id":"ops","name":"Operations","budget":390000}
]'><c2-table-column field="name" header="Team" width="2fr"></c2-table-column><c2-table-column field="budget" header="Budget" width="120px" align="end" format="currency" format-options='{"maximumFractionDigits":0}' rollup="sum"></c2-table-column></c2-tree-table>`,
  'treemap-chart': `<c2-treemap-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart--font-size:10px" aria-label="Market cap by sector" label-field="ticker" group-field="sector" data='[{"sector":"Tech","ticker":"AAPL","cap":34},{"sector":"Tech","ticker":"MSFT","cap":31},{"sector":"Tech","ticker":"NVDA","cap":29},{"sector":"Media","ticker":"GOOGL","cap":21},{"sector":"Media","ticker":"META","cap":14},{"sector":"Retail","ticker":"AMZN","cap":19},{"sector":"Retail","ticker":"TSLA","cap":8}]'><c2-chart-series field="cap" label="Market cap"></c2-chart-series></c2-treemap-chart>`,
  truncate: `<c2-truncate expandable style="max-width: 240px; --c2-truncate__content--line-clamp: 2">Quarterly revenue grew 18% year over year, led by the enterprise segment, while churn in the self-serve tier fell again.</c2-truncate>`,
  'unit-input': `<c2-unit-input aria-label="Eggs" value="2" unit="dozen" units="ea=1;dozen=12;case=144" style="width:220px"></c2-unit-input>`,
  upload: `<c2-upload style="--c2-upload--width:270px;--c2-upload__dropzone--padding:18px 14px" multiple max-files="5" aria-label="Upload files"><span slot="prompt">Drop files or <strong>browse</strong></span><span slot="hint">Up to 5 files</span></c2-upload>`,
  'video-grid': `<c2-video-grid style="width:260px;--c2-video-grid--height:148px;--c2-video-grid--padding:0px;--c2-video-grid--gap:4px;--c2-video-tile__overlay--inset:4px;--c2-video-tile__name--font-size:9px"><c2-video-tile name="Ana Ruiz" speaking level="0.6"></c2-video-tile><c2-video-tile name="Kenji Watanabe" muted></c2-video-tile><c2-video-tile name="Diego Fernández" muted></c2-video-tile><c2-video-tile name="Lea Müller" hand-raised muted></c2-video-tile></c2-video-grid>`,
  'video-player': `<c2-video-player style="width:280px" label="Product tour" src="/web-components/media/tour.webm" poster="/web-components/media/tour-poster.jpg" chapters='[{"start":0,"title":"Intro"},{"start":8,"title":"Dashboards"},{"start":16,"title":"Reports"}]'></c2-video-player>`,
  'video-tile': `<c2-video-tile style="width:220px" name="Ana Ruiz" speaking level="0.6"></c2-video-tile>`,
  'view-options': `<c2-view-options layouts="list board table" value='{"groupBy":"status"}' fields='[{"id":"status","label":"Status","groupable":true,"orderable":true,"property":true},{"id":"priority","label":"Priority","groupable":true,"orderable":true,"property":true}]'></c2-view-options>`,
  'virtual-list': `<c2-virtual-list aria-label="People" style="width:240px;height:132px" item-key="id" label-field="name" description-field="team" items='[{"id":"1","name":"Ada Lovelace","team":"Analytics"},{"id":"2","name":"Grace Hopper","team":"Compilers"},{"id":"3","name":"Alan Turing","team":"Research"},{"id":"4","name":"Katherine Johnson","team":"Flight"},{"id":"5","name":"Radia Perlman","team":"Networks"},{"id":"6","name":"Barbara Liskov","team":"Research"},{"id":"7","name":"Margaret Hamilton","team":"Flight"}]'></c2-virtual-list>`,
  'visually-hidden': `<div class="preview-row" style="flex-direction:column;gap:6px"><span style="font-size:22px;letter-spacing:3px;color:#f59e0b"><span aria-hidden="true">★★★★☆</span><c2-visually-hidden>Rated 4 out of 5 stars</c2-visually-hidden></span><span style="font-size:12px;color:var(--c2-theme--color-on-surface-variant, #71717a)">Read aloud: “Rated 4 out of 5 stars”</span></div>`,
  'waterfall-chart': `<c2-waterfall-chart style="width:280px;height:132px;--c2-chart--padding:4px;--c2-chart--font-size:10px;--c2-chart__axis--font-size:9px" aria-label="Revenue to net income" label-field="item" total-field="total" total-label="Net" legend="none" data='[{"item":"Revenue","amount":420,"total":true},{"item":"Costs","amount":-180},{"item":"Services","amount":35},{"item":"Opex","amount":-95},{"item":"Tax","amount":-40}]'><c2-chart-series field="amount" label="Amount"></c2-chart-series></c2-waterfall-chart>`,
  'week-planner': `<c2-week-planner locale="en-US" start-hour="8" end-hour="14" style="width:720px;max-width:none;zoom:0.34;--c2-week-planner--padding:16px;--c2-week-planner__hour--height:36px;--c2-week-planner__hour-label--font-size:16px;--c2-week-planner__day-header--font-size:18px;--c2-week-planner__event--font-size:16px" events='[{"title":"Stand-up","day":"mon","start":"08:30","end":"09:00"},{"title":"Workshop","day":"tue","start":"10:00","end":"12:00","color":"#b45309"},{"title":"Kids","day":"wed","start":"11:00","end":"14:00","color":"#0f766e"},{"title":"Stand-up","day":"thu","start":"08:30","end":"09:00"},{"title":"Football","day":"sat","start":"09:00","end":"12:00","color":"#0f766e"}]'></c2-week-planner>`,
  'wheel-picker': `<c2-wheel-picker label="Height" value="5;10" style="--c2-wheel-picker--visible-rows: 3" columns='[{"label":"Feet","suffix":"ft","options":["4","5","6","7"]},{"label":"Inches","suffix":"in","options":["8","9","10","11"]}]'></c2-wheel-picker>`,
  'working-indicator': `<div class="preview-row" style="flex-direction:column;align-items:flex-start">
  <c2-working-indicator messages='["Scheming","Pondering","Brewing"]' elapsed style="--c2-working-indicator__indicator--color:#d97757;--c2-working-indicator__label--color:#d97757;--c2-working-indicator__label--highlight-color:color-mix(in srgb, #d97757 45%, var(--c2-theme--color-on-surface, #18181b))"></c2-working-indicator>
  <c2-working-indicator indicator="dots" effect="wave" label="Generating"></c2-working-indicator>
  <c2-working-indicator state="done" done-label="Done in 14s"></c2-working-indicator>
</div>`,
}
