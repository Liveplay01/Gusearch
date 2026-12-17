; Update window. electron-updater runs the installer silently (/S), so a large update showed nothing for a long time.
; When the person clicked "install" (--updated plus --force-run), the installer drops silent mode: it shows its
; progress page, then starts Gusearch and closes. An update installed while quitting (no --force-run) stays invisible.
; This lives in the new installer, so it also works when the installed version is older.
!ifndef BUILD_UNINSTALLER
  Var gusUpdateWindow
!endif

!macro customInit
  StrCpy $gusUpdateWindow "0"
  ${if} ${Silent}
  ${andIf} ${isUpdated}
  ${andIf} ${isForceRun}
    StrCpy $gusUpdateWindow "1"
    SetSilent normal
  ${endIf}
!macroend

!macro customPageAfterChangeDir
  Function ShowUpdateHeader
    ${if} $gusUpdateWindow == "1"
      !insertmacro MUI_HEADER_TEXT "Gusearch wird aktualisiert" "Die neue Version öffnet sich gleich von selbst."
      BringToFront
    ${endIf}
  FunctionEnd
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW ShowUpdateHeader
!macroend

; Registers Gusearch as a browser Windows can offer under "Default apps" (per user, no admin rights needed).
; Windows 10/11 still ask the person to pick it in Settings once; the app cannot force that choice.
;
; Only a fresh install writes these keys. Writing "StartMenuInternet" and URL handlers is exactly what a
; browser hijacker does, so a silent update must not do it: Windows keeps the keys, an update has nothing to add.
; It also keeps antivirus heuristics away from the update, which is the only installer run most people ever see.
!macro customInstall
  ${ifNot} ${isUpdated}
    WriteRegStr HKCU "Software\Classes\GusearchURL" "" "Gusearch URL"
    WriteRegStr HKCU "Software\Classes\GusearchURL" "URL Protocol" ""
    WriteRegStr HKCU "Software\Classes\GusearchURL\shell\open\command" "" '"$INSTDIR\Gusearch.exe" "%1"'
    WriteRegStr HKCU "Software\Classes\GusearchHTML" "" "Gusearch HTML"
    WriteRegStr HKCU "Software\Classes\GusearchHTML\shell\open\command" "" '"$INSTDIR\Gusearch.exe" "%1"'
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch" "" "Gusearch"
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch\shell\open\command" "" '"$INSTDIR\Gusearch.exe"'
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch\Capabilities" "ApplicationName" "Gusearch"
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch\Capabilities" "ApplicationDescription" "Leiser, schneller und umbaubarer Browser"
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch\Capabilities\URLAssociations" "http" "GusearchURL"
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch\Capabilities\URLAssociations" "https" "GusearchURL"
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch\Capabilities\FileAssociations" ".html" "GusearchHTML"
    WriteRegStr HKCU "Software\Clients\StartMenuInternet\Gusearch\Capabilities\FileAssociations" ".htm" "GusearchHTML"
    WriteRegStr HKCU "Software\RegisteredApplications" "Gusearch" "Software\Clients\StartMenuInternet\Gusearch\Capabilities"
  ${endIf}
  ; The stable Gusearch.exe is a launcher without an icon resource of its own, so the shortcuts electron-builder
  ; creates would show the generic Windows icon. Keep the colour icon next to the profile and point both
  ; shortcuts there. The app rewrites the same file when the colour changes, so the icon cannot go missing.
  CreateDirectory "$LOCALAPPDATA\Gusearch\icons"
  ${ifNot} ${FileExists} "$LOCALAPPDATA\Gusearch\icons\Gusearch.ico"
    CopyFiles /SILENT "$INSTDIR\Gusearch.ico" "$LOCALAPPDATA\Gusearch\icons\Gusearch.ico"
  ${endIf}
  ${if} ${FileExists} "$newDesktopLink"
    CreateShortCut "$newDesktopLink" "$INSTDIR\Gusearch.exe" "" "$LOCALAPPDATA\Gusearch\icons\Gusearch.ico" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
  ${endIf}
  ${if} ${FileExists} "$newStartMenuLink"
    CreateShortCut "$newStartMenuLink" "$INSTDIR\Gusearch.exe" "" "$LOCALAPPDATA\Gusearch\icons\Gusearch.ico" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
  ${endIf}
  ; The update window must not wait for a click once the progress bar is full.
  ${if} $gusUpdateWindow == "1"
    SetAutoClose true
  ${endIf}
!macroend

; electron-builder leaves these two out as soon as customCheckAppRunning exists, but _CHECK_APP_RUNNING needs them.
!include "getProcessInfo.nsh"
Var pid

; Updating over an older version: electron-builder would copy that version's uninstaller to %TEMP% as
; old-uninstaller.exe and run it there, which antivirus programs report. Without UninstallString it skips that step,
; the new files replace the old ones in place and this installer writes the entry again. Shortcuts, registry entries
; and the profile stay. This hook runs right before that step, so a cancelled wizard changes nothing.
!macro customCheckAppRunning
  !insertmacro IS_POWERSHELL_AVAILABLE
  !insertmacro _CHECK_APP_RUNNING
  !ifndef BUILD_UNINSTALLER
    DeleteRegValue SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" "UninstallString"
    !ifdef UNINSTALL_REGISTRY_KEY_2
      DeleteRegValue SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY_2}" "UninstallString"
    !endif
  !endif
!macroend

; A browser is a per-user program: no "all users / only me" question, no administrator prompt.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; Welcome page with the Gusearch sidebar (build/installerSidebar.bmp). Skipped when an update runs the installer.
!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !define MUI_WELCOMEPAGE_TITLE "Willkommen bei Gusearch"
  !define MUI_WELCOMEPAGE_TEXT "Gusearch ist ein leiser, schneller und umbaubarer Browser.$\r$\n$\r$\nDie Installation braucht keine Administratorrechte und dauert wenige Sekunden. Klicke auf Weiter, um zu beginnen."
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Finish page: start the browser and, optionally, open the Windows page where the default browser is chosen.
; Windows does not let an app set itself as default; the person has to pick it there once.
!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function OpenDefaultApps
    ExecShell "open" "ms-settings:defaultapps"
  FunctionEnd

  ; Update window: no finish page, start the new version right away.
  Function SkipFinishOnUpdate
    ${if} $gusUpdateWindow == "1"
      HideWindow
      Call StartApp
      Abort
    ${endIf}
  FunctionEnd

  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipFinishOnUpdate
  !define MUI_FINISHPAGE_TITLE "Gusearch ist installiert"
  !define MUI_FINISHPAGE_TEXT "Alles ist bereit. Updates lädt Gusearch von selbst im Hintergrund und verwendet sie beim nächsten Start."
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !define MUI_FINISHPAGE_RUN_TEXT "Gusearch jetzt starten"
  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION "OpenDefaultApps"
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "Als Standardbrowser wählen (Windows-Einstellungen)"
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
  !insertmacro MUI_PAGE_FINISH
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Gusearch deinstallieren"
  !define MUI_WELCOMEPAGE_TEXT "Gusearch wird von diesem Computer entfernt. Ob dein Profil erhalten bleibt, fragen wir dich vor dem Entfernen.$\r$\n$\r$\nKlicke auf Weiter, um fortzufahren."
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

!macro customUnInstall
  ; Profile, history, bookmarks and settings live in %APPDATA%\Gusearch. Ask before touching them.
  ; Not asked when an update replaces the old version, and never in a silent uninstall (the data stays).
  ${ifNot} ${isUpdated}
  ${andIfNot} ${Silent}
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Sollen auch dein Profil, Verlauf, Lesezeichen und alle Einstellungen gelöscht werden?$\r$\n$\r$\nWähle Nein, um sie für eine spätere Neuinstallation zu behalten." IDNO gus_keep_data
    SetShellVarContext current
    RMDir /r "$APPDATA\Gusearch"
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endif}
    gus_keep_data:
  ${endIf}
  ; No versioned update payloads anymore: updates are applied in place beside the stable executable.
  ; Pending-update leftovers and the icons folder are cleaned by the app itself on start.
  ${ifNot} ${isUpdated}
    RMDir /r "$LOCALAPPDATA\Gusearch\icons"
  ${endIf}
  DeleteRegValue HKCU "Software\RegisteredApplications" "Gusearch"
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Gusearch"
  DeleteRegKey HKCU "Software\Classes\GusearchURL"
  DeleteRegKey HKCU "Software\Classes\GusearchHTML"
!macroend
