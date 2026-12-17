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

; White one-button pages instead of the wizard look.
!include "${BUILD_RESOURCES_DIR}\installer-ui.nsh"

!macro customHeader
  ManifestDPIAware true
!macroend

!macro customPageAfterChangeDir
  !insertmacro gusInstallerProgress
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
  ; Go on by itself once the progress bar is full.
  SetAutoClose true
!macroend

; electron-builder leaves these two out as soon as customCheckAppRunning exists, but _CHECK_APP_RUNNING needs them.
!include "getProcessInfo.nsh"
Var pid

; Updating over an older version: electron-builder would copy that version's uninstaller to %TEMP% as
; old-uninstaller.exe and run it there, which antivirus programs report. Without UninstallString it skips that step,
; the new files replace the old ones in place and this installer writes the entry again. Shortcuts, registry entries
; and the profile stay. This hook runs right before that step, so a cancelled wizard changes nothing.
!macro customCheckAppRunning
  ; The uninstaller shows its progress page already during this check, so style it first.
  !ifdef BUILD_UNINSTALLER
    ${ifNot} ${Silent}
      SetDetailsPrint none
      !insertmacro gusProgress hero-removing
    ${endIf}
  !endif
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

!macro customWelcomePage
  !insertmacro gusInstallerStart
!macroend

!macro customFinishPage
  Function gusLaunch
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd
  !insertmacro gusInstallerDone
!macroend

!macro customUnWelcomePage
  !insertmacro gusUninstallerStart
!macroend

!macro customUninstallPage
  !insertmacro gusUninstallerDone
!macroend

!macro customUnInstall
  ${ifNot} ${Silent}
    SetAutoClose true
  ${endIf}
  ; Profile, history, bookmarks and settings live in %APPDATA%\Gusearch. Only the ticked box removes them.
  ; Never when an update replaces the old version, and never in a silent uninstall (the data stays).
  ${ifNot} ${isUpdated}
  ${andIfNot} ${Silent}
  ${andIf} $gusDeleteData == ${BST_CHECKED}
    SetShellVarContext current
    RMDir /r "$APPDATA\Gusearch"
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endif}
  ${endIf}
  ; Icons live outside the installation folder; an update keeps them, an uninstall removes them.
  ${ifNot} ${isUpdated}
    RMDir /r "$LOCALAPPDATA\Gusearch\icons"
  ${endIf}
  DeleteRegValue HKCU "Software\RegisteredApplications" "Gusearch"
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Gusearch"
  DeleteRegKey HKCU "Software\Classes\GusearchURL"
  DeleteRegKey HKCU "Software\Classes\GusearchHTML"
!macroend
