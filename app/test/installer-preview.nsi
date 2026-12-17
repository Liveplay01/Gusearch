; Shows the installer or uninstaller pages without installing or removing anything.
; Build (npm run installer:art first):
;   makensis /INPUTCHARSET UTF8 /DOUT=C:\path\preview.exe test\installer-preview.nsi        installer pages
;   add /DBUILD_UNINSTALLER for the uninstaller pages, /DUPDATE for the update window
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
Name "Gusearch"
Caption "Gusearch Setup"
OutFile "${OUT}"
InstallDir "$TEMP\Gusearch-preview"

!define APP_FILENAME "Gusearch"
!define GUS_ART "..\build\installer-art"
!include MUI2.nsh
!include "..\build\installer-ui.nsh"

!macro _isUpdated _a _b _t _f
  !ifdef UPDATE
    !insertmacro _== 1 1 `${_t}` `${_f}`
  !else
    !insertmacro _== 0 1 `${_t}` `${_f}`
  !endif
!macroend
!define isUpdated `"" isUpdated ""`

!ifndef BUILD_UNINSTALLER
  Var gusUpdateWindow
  !insertmacro gusInstallerStart
  !insertmacro gusInstallerProgress
  !insertmacro MUI_PAGE_INSTFILES
  Function gusLaunch
  FunctionEnd
  !insertmacro gusInstallerDone

  Function .onInit
    StrCpy $gusUpdateWindow "0"
    !ifdef UPDATE
      StrCpy $gusUpdateWindow "1"
    !endif
  FunctionEnd

  Section
    SetDetailsPrint none
    Sleep 4000
    SetAutoClose true
  SectionEnd
!else
  !insertmacro gusUninstallerStart
  !insertmacro MUI_UNPAGE_INSTFILES
  !insertmacro gusUninstallerDone
  !insertmacro MUI_UNPAGE_FINISH

  ; NSIS only offers uninstaller pages inside an uninstaller: write one and run it.
  Function .onInit
    InitPluginsDir
    WriteUninstaller "$PLUGINSDIR\gus-preview-uninstall.exe"
    ExecWait '"$PLUGINSDIR\gus-preview-uninstall.exe" _?=$PLUGINSDIR'
    Quit
  FunctionEnd

  Section
  SectionEnd

  Section "Uninstall"
    SetDetailsPrint none
    !insertmacro gusProgress hero-removing
    Sleep 4000
    SetAutoClose true
  SectionEnd
!endif

!insertmacro MUI_LANGUAGE "German"
