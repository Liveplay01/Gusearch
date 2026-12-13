// One slim, round scrollbar for pages and shell (the shell repeats these rules in shell.css). Injected as a user style:
// a site that styles its own scrollbar keeps it.
export const SCROLLBAR_CSS = `::-webkit-scrollbar { width: 10px; height: 10px; background: transparent; }
::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent; }
::-webkit-scrollbar-thumb { min-height: 40px; border: 3px solid transparent; border-radius: 8px; background: rgb(128 128 128 / .5) padding-box; }
::-webkit-scrollbar-thumb:hover { border-width: 2px; background-color: rgb(128 128 128 / .75); }`
