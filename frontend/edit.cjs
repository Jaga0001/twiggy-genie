const fs=require('fs')
function edit(file,fn){fs.writeFileSync(file,fn(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')))}
edit('app/globals.css',s=>s.replace(/@media \(max-width: (550|600)px\) \{[^]*?\n\}\n/g,'').replace(/  \.(workspace \{ padding-bottom|composer-area \{ bottom|turn \{ scroll-margin-bottom).*\n/g,''))
edit('components/app-shell.tsx',s=>s.replace('minWidth: 78 + dishes.length * 94','"--comparison-width": 78 + dishes.length * 94 + "px" } as React.CSSProperties'.replace(' } as React.CSSProperties',' } as React.CSSProperties')).replace('as React.CSSProperties }}>','as React.CSSProperties}>').replace('className="account-button"','className="account-button" aria-label="Profile"').replace('workspace.style.top =','workspace.style.setProperty("--viewport-height", viewport.height + "px");\n        workspace.style.top ='))
edit('app/concierge.css',s=>{
const a=s.split('\n')
const keep=(start,end)=>a.slice(start-1,end).join('\n')
const mobile=`
@media (max-width: 700px) {
  .workspace { grid-template-rows: 60px minmax(0, 1fr) auto; padding-bottom: 0; }
  .workspace .bottom-nav { position: static; grid-row: 3; }
  .workspace > .app-header { min-height: 60px; padding-inline: 16px; gap: 4px; }
  .workspace .header-start { gap: 8px; }
  .workspace .brand { font-size: 0; gap: 0; }
  .workspace .brand-mark { width: 32px; height: 32px; }
  .workspace .location-button { padding: 0; gap: 4px; min-width: 0; }
  .workspace .location-button small { font-size: 12px; }
  .workspace .location-button strong { font-size: 14px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .workspace .location-button > span { min-width: 0; }
  .workspace .account-button { width: 44px; padding: 0; font-size: 0; }
  .workspace .header-actions > .mobile-only { display: none; }
  .workspace .chat { padding: 16px 16px 0; }
  .chat-scroll { scrollbar-width: none; }
  .workspace .welcome { margin-block: 0 auto; }
  .workspace .hero { grid-template: clamp(96px, 15dvh, 136px) auto / 1fr; min-height: 0; border-radius: 16px; box-shadow: none; }
  .workspace .hero-image { grid-row: 1; background-position: center 53%; }
  .workspace .hero-copy { padding: 16px; }
  .workspace .hero h1 { max-width: none; font-size: clamp(24px, 6.7vw, 30px); line-height: 1.12; }
  .workspace .hero p { margin-top: 8px; font-size: 14px; line-height: 1.4; }
  .workspace .hero-preferences { margin-top: 10px; flex-wrap: wrap; }
  .workspace .suggestion-title { margin-top: 18px; font-size: 20px; }
  .workspace .suggestions { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .workspace .idea { grid-template-columns: 58px minmax(0, 1fr); }
  .workspace .idea-image, .workspace .idea-label { min-height: 56px; }
  .workspace .idea-label { padding: 6px 10px; }
  .workspace .idea-label strong { font-size: 14px; }
  .workspace .idea-label small, .workspace .assistant-message > .brand-mark, .workspace .composer > svg { display: none; }
  .workspace .thread-heading { font-size: 22px; margin-bottom: 14px; }
  .workspace .user-message { max-width: 90%; }
  .workspace .assistant-message { grid-template-columns: minmax(0, 1fr); }
  .workspace .recommendations { margin-block: 14px; }
  .workspace .recommendations .results { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .workspace .dish-photo:not(.dish-thumb) { aspect-ratio: 2.45; }
  .workspace .dish-body { padding: 12px; gap: 5px; }
  .workspace .dish-title h4 { font-size: 17px; overflow-wrap: anywhere; }
  .workspace .dish-allergens { min-height: 0; font-size: 13px; }
  .workspace .dish-body .action { margin-top: 4px; }
  .workspace .restaurant-card { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "details details" "status action"; }
  .workspace .restaurant-card-meta { display: none; }
  .workspace .restaurant-card .menu-action { font-size: 14px; }
  .workspace .composer { gap: 0; padding: 5px 5px 5px 12px; }
  .workspace .composer textarea { white-space: pre-wrap; }
  .workspace .composer textarea::placeholder { white-space: nowrap; }
  .workspace #composer-help { justify-content: center; }
  .workspace #composer-help > span:first-child { display: none; }

  .workspace .comparison { padding: 0; border: 0; background: transparent; overflow: visible; }
  .comparison table, .comparison :is(thead, tbody, tfoot) { display: block; }
  .comparison tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
  .comparison tr > :is(th, td) { padding: 0; border: 0; font-size: 14px; }
  .comparison tr th:first-child { grid-column: 1 / -1; width: auto; margin-top: 10px; }
  .comparison th span { font-size: 13px; }
  .comparison h3 { font-size: 20px; }
  .comparison h3::after { display: none; }
  .comparison strong { font-size: 20px; }
  .comparison tfoot th { display: none; }
  .comparison tfoot { margin-top: 12px; }
  .workspace .comparison .action { font-size: 14px; }

${keep(787,821)}
  .workspace .demo-access-dialog { padding: 16px; }
  .workspace .profile-form-footer .profile-save { background: var(--pine); border-color: var(--pine); }
  .workspace :is(.drawer, .order-review) { height: var(--viewport-height, 100dvh); }
  .workspace .dialog .dialog-heading { position: sticky; top: 0; z-index: 2; background: var(--paper); }
  .workspace .profile-dialog, .workspace .orders-dialog, .workspace .location-dialog { max-height: min(92dvh, var(--viewport-height, 100dvh)); }
}
`
return [keep(1,212),keep(237,725),keep(831,1079),mobile,keep(1092,a.length)].join('\n').replace('min-height: calc(100dvh - 126px);','min-height: 0;').replace('position: fixed; inset: auto 0 0; z-index: 30','position: absolute; inset: auto 0 0; z-index: 30').replace('.comparison table {\n  table-layout:', '@media (min-width: 701px) {\n  .comparison table { min-width: var(--comparison-width); }\n}\n.comparison table {\n  table-layout:')
})
