export {}

/** Scoped stylesheet: injected once at module scope, like every official bundle. */
const CAPABILITY_STYLE_ID = 'capability-menu-section-css'
const CAPABILITY_MENU_CSS = `
.mc-preset-picker{box-sizing:border-box;height:30px;min-width:0;max-width:min(280px,100%);font:inherit;font-size:13px;font-weight:400;color:color-mix(in srgb,var(--dsw-alias-label-primary) 75%,var(--dsw-alias-label-secondary));background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:4px 10px;text-overflow:ellipsis}
.mc-section{display:flex;flex-direction:column;gap:12px;color:var(--dsw-alias-label-primary)}
.mc-policy-control{display:inline-flex;align-items:center;gap:6px;min-width:0;flex-shrink:0;flex-wrap:wrap}
.mc-sync-dialog{box-sizing:border-box;width:min(640px,calc(100vw - 32px));max-height:85vh;overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:24px;background:var(--dsw-alias-background-primary,#fff);color:var(--dsw-alias-label-primary);font:inherit}
.mc-sync-dialog::backdrop{background:rgb(0 0 0 / 35%)}
.mc-sync-dialog fieldset{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:16px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:12px}.mc-sync-dialog details{margin:12px 0}.mc-sync-dialog h2{font-size:18px}.mc-sync-dialog button{font:inherit;font-size:13px;cursor:pointer;padding:6px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:transparent;color:inherit}.mc-sync-dialog button:disabled{opacity:.5;cursor:default}.mc-sync-dialog button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.mc-sync-dialog p{line-height:1.6}.mc-sync-dialog label{display:inline-flex;align-items:center;gap:4px}
@media(max-width:640px){.mc-group-header{flex-wrap:wrap}.mc-group-header .mc-server-meta{flex-wrap:wrap;width:100%;padding-left:22px;box-sizing:border-box}}
.mc-heading{margin:0;font-size:18px;font-weight:600}
.mc-heading-row{display:flex;align-items:center;gap:12px;min-width:0;flex-wrap:wrap}
.mc-heading-actions{display:flex;align-items:baseline;justify-content:flex-end;gap:12px;flex-wrap:wrap;margin-left:auto;min-width:0;font-weight:400}
.mc-feedback-link{flex:none;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;white-space:nowrap;text-decoration:none;cursor:pointer}
.mc-desc{margin:0;color:var(--dsw-alias-label-tertiary);font-size:13px}
.mc-mode-failure{font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-mode-failure>summary{cursor:pointer;color:var(--dsw-alias-state-error-primary)}
.mc-mode-failure-body{padding:8px 0;overflow-wrap:anywhere}
.mc-mode-failure-body p{margin:0 0 8px;white-space:pre-wrap}
.mc-text-btn{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;padding:3px 0;cursor:pointer;white-space:nowrap}
.mc-text-btn:not(:disabled):hover,.mc-feedback-link:hover{color:var(--dsw-alias-label-primary)}
.mc-text-btn:disabled{cursor:default;opacity:.6}
.mc-update-link{color:var(--dsw-alias-state-business-primary)}
.mc-update-link:not(:disabled):hover{color:var(--dsw-alias-state-business-primary);text-decoration:underline;text-underline-offset:3px}
.mc-text-btn:focus-visible,.mc-feedback-link:focus-visible,.mc-preset-picker:focus-visible,.mc-mode-failure>summary:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:3px}
.mc-tabs .mc-heading-actions{gap:12px;padding-bottom:7px}
.mc-skill-browse-note{margin:0;padding:8px 12px;font-size:12px;line-height:20px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.mc-skill-browse-error{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;font-size:12px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.mc-skill-browse-error details{width:100%;color:var(--dsw-alias-label-secondary)}
.mc-skill-browse-error summary{cursor:pointer}
.mc-version{flex:none;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:20px;white-space:nowrap;cursor:default}
.mc-update-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.mc-update-dialog{width:min(500px,calc(100vw - 48px))}
.mc-update-actions{flex-wrap:wrap}
.mc-update-actions .mc-update-cancel{margin-right:auto}
.mc-update-steps{display:flex;flex-direction:column;gap:8px}
.mc-update-steps pre{margin:0;padding:10px 12px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;white-space:pre-wrap;word-break:break-all}
.mc-summary{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;align-items:center;margin-left:auto}
.mc-catalog-btn{border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;padding:0 10px;cursor:pointer;white-space:nowrap}
.mc-catalog-btn:hover{border-color:var(--dsw-alias-border-l3);background:var(--dsw-alias-interactive-bg-hover)}
/* 忙碌态靠变淡表示，而不是换文案：换文案会改按钮宽度，把这行挤到第二行。 */
.mc-catalog-btn:disabled{cursor:default;opacity:.6}
.mc-catalog-tabs{padding:8px 16px 0;justify-content:space-between;gap:8px 20px;flex-wrap:wrap}
.mc-catalog-actions{display:flex;align-items:center;justify-content:flex-end;gap:12px;margin-left:auto;padding-bottom:5px;position:relative}
.mc-transfer-inline-status{position:absolute;top:100%;right:0;z-index:1;white-space:nowrap;font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-catalog-toolbar{display:flex;align-items:center;gap:12px;padding:8px 16px 0;min-width:0}
.mc-catalog-toolbar .mc-catalog-path{flex:1 1 auto;min-width:0;padding:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-summary-setting{display:flex;align-items:center;gap:8px;flex:none;font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-summary-setting input{box-sizing:border-box;width:76px;padding:4px 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit}
.mc-catalog-limit-error{padding:4px 16px 0;margin:0;font-size:12px}
@media(max-width:600px){.mc-catalog-toolbar{flex-wrap:wrap}.mc-catalog-toolbar .mc-catalog-path{flex-basis:100%}.mc-summary-setting{flex-wrap:wrap;justify-content:flex-end;margin-left:auto}}
.mc-catalog-path{padding:8px 16px 0;margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);word-break:break-all}
.mc-search-result{padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-search-result:first-child{padding-top:0}
.mc-search-result:last-child{border-bottom:0}
.mc-search-result-head{display:flex;align-items:center;gap:8px;font-size:12px;line-height:20px}
.mc-search-result-id{font-family:var(--dsw-font-markdown-code-block-font-family);overflow-wrap:anywhere}
.mc-search-result-summary{margin:4px 0 0;font-size:13px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}
.mc-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;line-height:20px;white-space:nowrap}
/* 三态圆点：常驻=实心、按需=半实心、禁用=圆环+斜杠（禁行标志）。
   形状区分之外仍保留色盲友好（蓝-黄轴）：冷蓝=常驻、暖琥珀=按需、中性灰=禁用。
   三个状态都用内联 SVG 做 mask 绘制，保证 10px 下也是矢量正圆（避免 CSS
   border-radius 小尺寸的方圆变形）；禁用不用空心圆：在「禁用 · 0」这类计数旁，
   空心圆容易被误读成数字 0。 */
.mc-dot{position:relative;width:13px;height:13px;border-radius:50%;flex:none;box-sizing:border-box}
.mc-dot--resident{--mc-dot:#527a9c;background:var(--mc-dot);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='5.3' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='5.3' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat}
.mc-dot--on-demand{--mc-dot:#a57c33;background:var(--mc-dot);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cpath d='M1.4 6 A4.6 4.6 0 0 1 10.6 6 Z' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cpath d='M1.4 6 A4.6 4.6 0 0 1 10.6 6 Z' fill='%23000'/%3E%3C/svg%3E") center/contain no-repeat}
.mc-dot--disabled{--mc-dot:#7e7477;background:var(--mc-dot);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cline x1='3' y1='9' x2='9' y2='3' stroke='%23000' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Ccircle cx='6' cy='6' r='4.6' fill='none' stroke='%23000' stroke-width='1.4'/%3E%3Cline x1='3' y1='9' x2='9' y2='3' stroke='%23000' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat}
body[data-ds-dark-theme] .mc-dot--resident{--mc-dot:#96b6d1}
body[data-ds-dark-theme] .mc-dot--on-demand{--mc-dot:#d4b26b}
body[data-ds-dark-theme] .mc-dot--disabled{--mc-dot:#b8abad}
/* 同上色系（低饱和灰调）：仅文字着色，不加背景，浅/深主题各一档。 */
.mc-chip--resident{color:#527a9c}
.mc-chip--on-demand{color:#a57c33}
.mc-chip--disabled{color:#7e7477}
body[data-ds-dark-theme] .mc-chip--resident{color:#96b6d1}
body[data-ds-dark-theme] .mc-chip--on-demand{color:#d4b26b}
body[data-ds-dark-theme] .mc-chip--disabled{color:#b8abad}
.mc-tabs{border-bottom:1px solid var(--dsw-alias-border-l2);display:flex;align-items:flex-end;justify-content:space-between;gap:8px 22px;flex-wrap:wrap}
/* 名字过滤框：两个 tab 共用一条，宽度占满，与下方列表左对齐。
   它属于上面的主 tab 栏，不属于下面的列表，所以两侧都把 .mc-section 的 12px
   栏距收掉一部分：下划线—6px—输入框—8px—全局/项目 子页签文字（后者里的 4px
   是子页签自己的 padding-top）。改之前是 12+12=24px 和 12+4=16px，读起来像
   两个不相干的块。 */
.mc-filter{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding-top:0;margin-top:-6px;margin-bottom:-8px}
.mc-filter input{box-sizing:border-box;flex:1 1 180px;width:0;min-width:140px;padding:6px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:13px;line-height:18px}
.mc-filter input:hover{border-color:var(--dsw-alias-border-l3)}
.mc-filter input:focus{outline:none;border-color:var(--dsw-alias-label-tertiary);box-shadow:inset 0 0 0 1px var(--dsw-alias-label-tertiary)}
/* Skills source tabs (global/project/preset): same underline chrome, no right-side summary. */
.mc-subtabs{border-bottom:1px solid var(--dsw-alias-border-l2);display:flex;align-items:flex-end;gap:22px}
.mc-tab-group{display:flex;align-items:flex-end;gap:22px}
.mc-tab{color:var(--dsw-alias-label-tertiary);font:inherit;cursor:pointer;background:0 0;border:0;padding:7px 1px 9px;font-size:13px;line-height:20px;position:relative}
.mc-tab:hover,.mc-tab[data-active=true]{color:var(--dsw-alias-label-primary)}
.mc-tab[data-active=true]:after,.mc-tab:focus-visible:after{background:var(--dsw-alias-label-primary);content:"";border-radius:2px 2px 0 0;height:2px;position:absolute;bottom:-1px;left:0;right:0}
.mc-tab:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px;color:var(--dsw-alias-label-primary);border-radius:2px}
/* 面板的第一行必须和另一个 tab 的第一行从过滤框下沿出发走同样远，否则切 tab 时
   首行会跳一下。这里留 4px，加上 .mc-section 的 4px 栏距（过滤框那侧被 -8px 收
   掉后剩 4px）= 8px，正好是 Skills 面板子页签文字的位置（4px 栏距 + 子页签自己
   的 4px padding-top）。原来这里是 12px，Tools 的首个分组因此落在过滤框下 16px
   处，比「全局技能」那行低一半。 */
.mc-panel{min-width:0;padding-top:4px}
/* Skills panel: its first row is the source sub-tab bar, and that bar
   belongs to the header stack above it (rule → name filter → sub-tabs) rather
   than to the list below. So the panel adds no padding of its own, and the
   sub-tab labels keep a 4px top padding instead of the 7px they share with the
   primary tabs. */
.mc-panel--tight{padding-top:0}
.mc-panel--tight .mc-subtabs .mc-tab{padding-top:4px}
.mc-panel-inner{display:flex;flex-direction:column;gap:14px}
.mc-skill-update-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--dsw-alias-border-l2)}
.mc-skill-update-toolbar .mc-skill-update-head{margin-left:auto;justify-content:flex-end}
.mc-skill-updates{display:flex;flex-direction:column;gap:8px;font-size:12px;color:var(--dsw-alias-label-caption)}
.mc-skill-update-head,.mc-skill-update-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mc-skill-toolbar-action{appearance:none;display:inline-flex;align-items:center;gap:4px;border:0;border-radius:0;box-shadow:none;background:transparent;padding:0;color:var(--dsw-alias-label-secondary);font:inherit;line-height:20px;white-space:nowrap;cursor:pointer}
.mc-skill-toolbar-action:hover{color:var(--dsw-alias-label-primary);background:transparent}
.mc-skill-toolbar-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:3px}
.mc-skill-toolbar-action:disabled{opacity:.6;cursor:default}
.mc-skill-update-status{min-width:0;overflow-wrap:anywhere}
.mc-skill-update-row{border-top:1px solid var(--dsw-alias-border-l2);padding-top:8px;font-size:12px}
.mc-skill-update-result{display:flex;align-items:center;gap:8px;min-width:0;width:100%}
.mc-skill-update-result strong{min-width:0;max-width:50%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-skill-update-result>span:not(.mc-skill-commit){flex-shrink:0}
.mc-skill-update-result a{color:color-mix(in srgb,var(--dsw-alias-label-primary) 45%,#8b9b92);text-decoration:none}
.mc-skill-update-result a:hover,.mc-skill-update-result a:focus-visible{text-decoration:underline;text-underline-offset:3px}
.mc-skill-commit-link{flex-shrink:0;font-variant-numeric:tabular-nums}
.mc-skill-commit{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}
.mc-skill-update-row details{width:100%}
.mc-skill-update-row li{overflow-wrap:anywhere}
.mc-group{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;overflow:hidden}
.mc-group-header{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-width:0;padding:10px 12px;background:var(--dsw-alias-bg-layer-1);border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.mc-group-header:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-group-header:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}
.mc-chevron{color:var(--dsw-alias-label-tertiary);transition:transform .15s ease;flex:none}
.mc-chevron--open{transform:rotate(90deg)}
.mc-server-name{font-weight:600;font-size:14px;line-height:20px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-server-count{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);flex:none}
.mc-server-meta{margin-left:auto;display:flex;align-items:center;justify-content:flex-end;gap:8px;font-size:12px;color:var(--dsw-alias-label-tertiary);flex:none;min-width:0}
.mc-counts{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap}
.mc-count{font-size:11px;line-height:18px;padding:0 8px;border-radius:999px;border:1px solid transparent;font-family:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.mc-count:hover{border-color:var(--dsw-alias-border-l3)}
.mc-count:disabled{cursor:default;opacity:.6}
.mc-count--resident{color:#527a9c}
.mc-count--on-demand{color:#a57c33}
.mc-count--disabled{color:#7e7477}
body[data-ds-dark-theme] .mc-count--resident{color:#96b6d1}
body[data-ds-dark-theme] .mc-count--on-demand{color:#d4b26b}
body[data-ds-dark-theme] .mc-count--disabled{color:#b8abad}
/* 「编辑」是动作，不是分类计数：沿用 chip 的尺寸以对齐，但用次要文字色、hover
   才变蓝加下划线。裸用 .mc-count 时会继承 .mc-section 的 label-primary（浅色
   主题下近黑），夹在着色的计数 chip 旁会读成一枚没有圆点的黑色 chip。 */
.mc-count--action{color:var(--dsw-alias-label-secondary)}
.mc-count--action:hover{color:var(--dsw-alias-state-business-primary);text-decoration:underline}
.mc-tools{border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}
.mc-tool{box-sizing:border-box;display:flex;align-items:center;flex-wrap:wrap;gap:10px;width:100%;min-width:0;padding:7px 12px 7px 26px;font-size:13px;line-height:20px;cursor:pointer}
.mc-tool:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-tool-name{font-family:var(--dsw-font-markdown-code-block-font-family);font-size:12px;color:var(--dsw-alias-label-primary);flex:1 1 0;min-width:80px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-tool-meta{margin-left:auto;display:flex;align-items:center;gap:8px;flex:none}
.mc-tag{font-size:11px;line-height:18px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary)}
.mc-empty{padding:16px;text-align:center;font-size:13px;color:var(--dsw-alias-label-tertiary);border:1px dashed var(--dsw-alias-border-l2);border-radius:8px}
.mc-error{padding:12px;border:1px solid var(--dsw-alias-state-error-primary);border-radius:8px;color:var(--dsw-alias-state-error-primary);font-size:13px}
.mc-error p{margin:0}
.mc-error p.mc-error-hint{margin-top:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
.mc-error-actions{display:flex;justify-content:flex-end;margin-top:10px}
.mc-notice{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:13px}
.mc-skill{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}
.mc-skill-row{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-width:0;padding:10px 12px;background:0 0;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer}
.mc-skill-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-skill-name{font-weight:600;font-size:14px;line-height:20px;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-skill-meta{margin-left:auto;display:flex;align-items:center;gap:8px;flex:0 1 auto;min-width:0}
/* A row has no room for prose: let a long source label truncate instead of
   pushing the row's buttons past the right edge. */
.mc-source{font-size:11px;line-height:18px;color:var(--dsw-alias-label-caption);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
/* One sentence to confirm a row action: the shared modal chrome, sized down. */
.mc-confirm-dialog{width:min(420px,calc(100vw - 48px))}
.mc-search-dialog{width:min(520px,calc(100vw - 48px))}
.mc-confirm-body{display:flex;flex-direction:column;gap:12px;padding:14px 16px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.mc-confirm-body p{margin:0}
.mc-search-field{display:flex;flex-direction:column;gap:5px;color:var(--dsw-alias-label-primary)}
.mc-search-label-row{display:flex;align-items:baseline;justify-content:space-between;gap:4px 8px;flex-wrap:wrap}
.mc-search-label-row span{flex:1 1 260px;text-align:right;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}
.mc-search-field input,.mc-search-field textarea{box-sizing:border-box;width:100%;padding:7px 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:13px}
.mc-search-field textarea{min-height:116px;resize:vertical}
.mc-search-hint{font-size:12px;color:var(--dsw-alias-label-tertiary)}
.mc-search-restore{margin-right:auto}
/* A directory has no spaces to break at, and the modal is where it can show in
   full: wrap it instead of truncating it the way a row's 来源 slot must. */
.mc-confirm-path{font-family:var(--dsw-font-markdown-code-block-font-family);word-break:break-all}
.mc-confirm-actions{display:flex;justify-content:flex-end;gap:8px}
.mc-skill-body{border-top:1px solid var(--dsw-alias-border-l1);padding:8px 12px 12px}
/* 预设技能组：预设 id 是页签之下的分组小标题，不是新一级页签。 */
.mc-skill-group{display:flex;flex-direction:column;gap:8px;min-width:0}
.mc-skill-group-title{font-size:12px;line-height:18px;font-weight:600;color:var(--dsw-alias-label-secondary);padding:0 2px}
.mc-tree{display:flex;flex-direction:column;gap:2px;font-size:13px;line-height:20px}
.mc-tree-row{display:flex;align-items:center;gap:8px;padding:3px 4px;border-radius:6px;cursor:pointer;min-width:0}
.mc-tree-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-tree-indent{flex:none;width:16px}
.mc-tree-icon{flex:none;color:var(--dsw-alias-label-tertiary);display:inline-flex}
.mc-tree-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mc-tree-file:hover .mc-tree-name{color:var(--dsw-alias-label-primary)}
.mc-preview-mask{position:fixed;inset:0;background:var(--dsw-alias-bg-mask-2);display:flex;align-items:center;justify-content:center;z-index:1000}
.mc-preview{width:min(720px,calc(100vw - 48px));max-height:min(560px,calc(100vh - 96px));display:flex;flex-direction:column;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:10px;box-shadow:var(--dsw-alias-bg-mask-drop)}
.mc-preview-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-preview-title{font-size:13px;line-height:20px;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.mc-preview-close{flex:none;padding:2px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}
.mc-preview-close:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mc-preview-body{overflow:auto;flex:1 1 auto;min-height:0;padding:14px 16px;color:var(--dsw-alias-label-primary)}
.mc-preview-body>pre,.mc-preview-plain{margin:0;font-family:var(--dsw-font-markdown-code-block-font-family);font-size:12px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}
.mc-tool-description{padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-frontmatter{width:100%;margin:0 0 20px;border-collapse:collapse;table-layout:fixed;font-size:13px;line-height:20px}
.mc-frontmatter th,.mc-frontmatter td{padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:top;text-align:left}
.mc-frontmatter th{width:130px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.mc-frontmatter td{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;white-space:pre-wrap}
.mc-preview-hint{padding:16px;text-align:center;font-size:13px;color:var(--dsw-alias-label-tertiary)}
/* Two transfer dialogs share the same compact form layout. */
.mc-transfer-dialog{width:min(560px,calc(100vw - 32px));padding:0;overflow:auto}
.mc-transfer-header{position:relative;padding:20px 24px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.mc-transfer-dialog .mc-transfer-header h2{margin:0;padding-right:72px;font-size:17px;line-height:24px}
.mc-transfer-dialog .mc-transfer-close{position:absolute;top:16px;right:20px;border:0;background:transparent;color:var(--dsw-alias-label-secondary)}
.mc-transfer-header p{margin:7px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
.mc-transfer-body,.mc-transfer-dialog fieldset{display:flex;flex-direction:column;align-items:stretch;gap:16px;margin:0;padding:20px 24px;border:0;min-width:0}
.mc-transfer-body .mc-empty{margin:0}
.mc-transfer-summary{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.mc-transfer-json{font-size:12px;color:var(--dsw-alias-label-secondary)}
.mc-transfer-json .mc-policy-text{display:block;margin:0;padding:0;border:0;border-radius:0;background:transparent;max-height:280px;overflow:auto;resize:none}
.mc-transfer-file-row{display:flex;align-items:center;gap:10px;min-width:0}
.mc-transfer-dialog .mc-transfer-paste-label{font-weight:400;line-height:20px;flex:none;margin-left:auto;font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.mc-transfer-file-input[hidden]{display:none!important}
.mc-transfer-dialog .mc-transfer-file-button{font-weight:400;display:inline-flex;align-items:center;flex:none;padding:6px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);font-size:13px;line-height:20px;cursor:pointer}
.mc-transfer-file-input:focus-visible+.mc-transfer-file-button{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
.mc-transfer-file-name{font-weight:400;line-height:20px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:12px}
.mc-transfer-dialog .mc-policy-field{display:flex;flex-direction:column;align-items:stretch;gap:8px;width:100%;font-size:13px;color:var(--dsw-alias-label-secondary)}
.mc-policy-text{box-sizing:border-box;width:100%;min-height:150px;resize:vertical;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-markdown-code-block-font-family);font-size:12px;line-height:18px}
.mc-transfer-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:14px 24px;border-top:1px solid var(--dsw-alias-border-l1)}
.mc-transfer-dialog .mc-transfer-secondary:not(:disabled){border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
.mc-transfer-dialog .mc-transfer-primary:not(:disabled){background:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary);color:#fff}
.mc-transfer-error{margin:0 24px 16px;font-size:12px;overflow-wrap:anywhere}
.mc-transfer-body .mc-error{margin:0}
.mc-transfer-copy-status{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.mc-policy-preview{display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:20px}
.mc-policy-preview{padding:12px 14px;border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.mc-policy-preview p{margin:0}
.mc-policy-preview ul{margin:0;padding-left:18px;max-height:180px;overflow:auto;font-size:12px;line-height:18px}
`
if (typeof document !== 'undefined' && document.querySelector(`style[data-css-id="${CAPABILITY_STYLE_ID}"]`) === null) {
  const tag = document.createElement('style')
  tag.dataset.cssId = CAPABILITY_STYLE_ID
  tag.textContent = CAPABILITY_MENU_CSS
  document.head.appendChild(tag)
}
