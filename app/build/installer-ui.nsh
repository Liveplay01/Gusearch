; Look of installer and uninstaller: one white window, one picture, one button per page.
; The NSIS wizard stays underneath; its header, lines and buttons are hidden or moved out of sight.
; The buttons are only moved, so Enter and Esc still work.
; This file holds no install logic, so test/installer-preview.nsi can show every page without touching the system.
; The host script provides: ${APP_FILENAME}, ${isUpdated}, $gusUpdateWindow (installer), Function gusLaunch (installer).
; Pictures come from scripts/make-installer-art.cjs (npm run installer:art).

!include nsDialogs.nsh
!include LogicLib.nsh
!include FileFunc.nsh

!ifndef GUS_ART
  !define GUS_ART "${BUILD_RESOURCES_DIR}\installer-art"
!endif

; Window and picture sizes in pixels at 100 % scaling.
!define GUS_W 360
!define GUS_H 400
!define GUS_HERO_W 320
!define GUS_HERO_H 200
!define GUS_BUTTON_W 220
!define GUS_BUTTON_H 44
!define GUS_BUTTON_Y 244
!define GUS_EXTRA_Y 310
!define GUS_BAR_Y 264

!ifndef BUILD_UNINSTALLER
  !define MUI_CUSTOMFUNCTION_GUIINIT gusGuiInit
!else
  !define MUI_CUSTOMFUNCTION_UNGUIINIT un.gusGuiInit
!endif

Var gusDpi
Var gusArt
Var gusFont
Var gusImage

; Logical pixels to device pixels.
!macro gusPx OUT VALUE
  IntOp ${OUT} ${VALUE} * $gusDpi
  IntOp ${OUT} ${OUT} / 96
!macroend

; Size of a picture in the chosen art scale.
!macro gusArtPx OUT VALUE
  IntOp ${OUT} ${VALUE} * $gusArt
  IntOp ${OUT} ${OUT} / 100
!macroend

; Unpacks one picture in the scale that fits this screen to $PLUGINSDIR\NAME.bmp.
!macro gusFile NAME
  InitPluginsDir
  ${If} $gusArt == 200
    File "/oname=$PLUGINSDIR\${NAME}.bmp" "${GUS_ART}\${NAME}@200.bmp"
  ${ElseIf} $gusArt == 150
    File "/oname=$PLUGINSDIR\${NAME}.bmp" "${GUS_ART}\${NAME}@150.bmp"
  ${ElseIf} $gusArt == 125
    File "/oname=$PLUGINSDIR\${NAME}.bmp" "${GUS_ART}\${NAME}@125.bmp"
  ${Else}
    File "/oname=$PLUGINSDIR\${NAME}.bmp" "${GUS_ART}\${NAME}@100.bmp"
  ${EndIf}
!macroend

; Picture centred at height Y on the current nsDialogs page. CTL gets the control.
!macro gusPicture CTL NAME Y WIDTH HEIGHT
  !insertmacro gusFile ${NAME}
  !insertmacro gusArtPx $1 ${WIDTH}
  !insertmacro gusArtPx $2 ${HEIGHT}
  !insertmacro gusPx $3 ${GUS_W}
  IntOp $3 $3 - $1
  IntOp $3 $3 / 2
  !insertmacro gusPx $4 ${Y}
  ${NSD_CreateBitmap} $3 $4 $1 $2 ""
  Pop ${CTL}
  ${NSD_SetImage} ${CTL} "$PLUGINSDIR\${NAME}.bmp" $gusImage
!macroend

; A control of the given logical size, centred at height Y.
!macro gusCentred KIND CTL Y WIDTH HEIGHT TEXT
  !insertmacro gusPx $1 ${WIDTH}
  !insertmacro gusPx $2 ${HEIGHT}
  !insertmacro gusPx $3 ${GUS_W}
  IntOp $3 $3 - $1
  IntOp $3 $3 / 2
  !insertmacro gusPx $4 ${Y}
  ${NSD_Create${KIND}} $3 $4 $1 $2 "${TEXT}"
  Pop ${CTL}
  SendMessage ${CTL} ${WM_SETFONT} $gusFont 1
!macroend

!macro gusPageBegin
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  SetCtlColors $0 "" FFFFFF
!macroend

!macro gusHide ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  ShowWindow $0 ${SW_HIDE}
!macroend

!macro gusMoveAway ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  System::Call 'user32::MoveWindow(p r0, i -4000, i 0, i 10, i 10, i 0)'
!macroend

; NSIS locks closing after the progress page; the last page may be closed again.
!macro gusAllowClose
  GetDlgItem $0 $HWNDPARENT 2
  EnableWindow $0 1
  System::Call 'user32::GetSystemMenu(p $HWNDPARENT, i 0) p.r1'
  System::Call 'user32::EnableMenuItem(p r1, i 0xF060, i 0)'
!macroend

; Turns the NSIS progress page into: picture NAME and a thin orange bar.
; Creates no windows, so it may also run inside a section (the uninstaller does).
!macro gusProgress NAME
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  !insertmacro gusFile ${NAME}
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 "" FFFFFF
  ; NSIS keeps this page at its template size; stretch it to the window, or the bar is cut off.
  !insertmacro gusPx $1 ${GUS_W}
  !insertmacro gusPx $2 ${GUS_H}
  System::Call 'user32::MoveWindow(p r0, i 0, i 0, i r1, i r2, i 0)'
  GetDlgItem $1 $0 1016
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $0 1027
  ShowWindow $1 ${SW_HIDE}

  ; The status line becomes the picture.
  GetDlgItem $1 $0 1006
  System::Call 'user32::SetWindowLong(p r1, i -16, i 0x5000000E)'
  System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\${NAME}.bmp", i 0, i 0, i 0, i 0x10) p.r2'
  SendMessage $1 0x172 0 $2
  !insertmacro gusArtPx $2 ${GUS_HERO_W}
  !insertmacro gusArtPx $3 ${GUS_HERO_H}
  !insertmacro gusPx $4 ${GUS_W}
  IntOp $4 $4 - $2
  IntOp $4 $4 / 2
  !insertmacro gusPx $5 10
  System::Call 'user32::SetWindowPos(p r1, p 0, i r4, i r5, i r2, i r3, i 0x24)'

  GetDlgItem $1 $0 1004
  System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
  System::Call 'user32::SetWindowLong(p r1, i -20, i 0)'
  System::Call 'user32::SetWindowLong(p r1, i -16, i 0x50000001)'
  SendMessage $1 0x409 0 0x001A65E8
  SendMessage $1 0x2001 0 0x00E7E9EC
  !insertmacro gusPx $2 ${GUS_BUTTON_W}
  !insertmacro gusPx $3 4
  !insertmacro gusPx $4 ${GUS_W}
  IntOp $4 $4 - $2
  IntOp $4 $4 / 2
  !insertmacro gusPx $5 ${GUS_BAR_Y}
  System::Call 'user32::SetWindowPos(p r1, p 0, i r4, i r5, i r2, i r3, i 0x24)'
  System::Call 'user32::InvalidateRect(p r0, p 0, i 1)'
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend

; Window setup, the same for installer and uninstaller.
!macro gusCore UN
  Function ${UN}gusGuiInit
    System::Call 'user32::GetDC(p 0) p.r0'
    System::Call 'gdi32::GetDeviceCaps(p r0, i 88) i.r1'
    System::Call 'user32::ReleaseDC(p 0, p r0)'
    StrCpy $gusDpi $1
    ${If} $gusDpi >= 192
      StrCpy $gusArt 200
    ${ElseIf} $gusDpi >= 144
      StrCpy $gusArt 150
    ${ElseIf} $gusDpi >= 120
      StrCpy $gusArt 125
    ${Else}
      StrCpy $gusArt 100
    ${EndIf}
    CreateFont $gusFont "Segoe UI" 10 400

    !insertmacro gusHide 1028
    !insertmacro gusHide 1034
    !insertmacro gusHide 1035
    !insertmacro gusHide 1036
    !insertmacro gusHide 1037
    !insertmacro gusHide 1038
    !insertmacro gusHide 1039
    !insertmacro gusHide 1045
    !insertmacro gusHide 1046
    !insertmacro gusHide 1256
    !insertmacro gusMoveAway 1
    !insertmacro gusMoveAway 2
    !insertmacro gusMoveAway 3
    SetCtlColors $HWNDPARENT "" FFFFFF

    ; White title bar without icon and text (Windows 11; Windows 10 keeps its normal bar). It stays draggable.
    System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x00FFFFFF, i 4)'
    System::Call '*(i 3, i 3) p.r0'
    System::Call 'uxtheme::SetWindowThemeAttribute(p $HWNDPARENT, i 1, p r0, i 8)'
    System::Free $0

    ; Window size from the wanted client size, centred on the work area.
    !insertmacro gusPx $1 ${GUS_W}
    !insertmacro gusPx $2 ${GUS_H}
    System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -16) i.r3'
    System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -20) i.r4'
    System::Call '*(i 0, i 0, i r1, i r2) p.r0'
    System::Call 'user32::AdjustWindowRectEx(p r0, i r3, i 0, i r4)'
    System::Call '*$0(i .r3, i .r4, i .r5, i .r6)'
    IntOp $5 $5 - $3
    IntOp $6 $6 - $4
    System::Call 'user32::SystemParametersInfo(i 48, i 0, p r0, i 0)'
    System::Call '*$0(i .r3, i .r4, i .r7, i .r8)'
    System::Free $0
    IntOp $7 $7 - $3
    IntOp $7 $7 - $5
    IntOp $7 $7 / 2
    IntOp $7 $7 + $3
    IntOp $8 $8 - $4
    IntOp $8 $8 - $6
    IntOp $8 $8 / 2
    IntOp $8 $8 + $4
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r7, i r8, i r5, i r6, i 0x24)'
    GetDlgItem $0 $HWNDPARENT 1018
    System::Call 'user32::MoveWindow(p r0, i 0, i 0, i r1, i r2, i 0)'
  FunctionEnd
!macroend

!macro gusNextPage
  Pop $0
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
!macroend

!ifndef BUILD_UNINSTALLER
  Var gusPathLink
  Var gusDefaultBox

  ; Start page (with "Speicherort ändern"), then the NSIS progress page, then the done page.
  !macro gusInstallerStart
    !insertmacro gusCore ""

    Function gusStartPage
      ${If} ${isUpdated}
        Abort
      ${EndIf}
      !insertmacro gusPageBegin
      !insertmacro gusPicture $0 hero-start 10 ${GUS_HERO_W} ${GUS_HERO_H}
      !insertmacro gusPicture $0 button-install ${GUS_BUTTON_Y} ${GUS_BUTTON_W} ${GUS_BUTTON_H}
      ${NSD_OnClick} $0 gusNext
      !insertmacro gusCentred Label $gusPathLink ${GUS_EXTRA_Y} 320 40 "Speicherort ändern"
      ${NSD_AddStyle} $gusPathLink 1 ; SS_CENTER
      SetCtlColors $gusPathLink 6E6A66 FFFFFF
      ${NSD_OnClick} $gusPathLink gusChooseFolder
      nsDialogs::Show
    FunctionEnd

    Function gusNext
      !insertmacro gusNextPage
    FunctionEnd

    ; The uninstaller removes the whole folder, so it must always be one of our own.
    Function gusChooseFolder
      Pop $0
      nsDialogs::SelectFolderDialog "Speicherort für Gusearch" "$INSTDIR"
      Pop $0
      ${If} $0 == error
        Return
      ${EndIf}
      StrCpy $1 $0 1 -1
      ${If} $1 == "\"
        StrCpy $0 $0 -1
      ${EndIf}
      ${GetFileName} "$0" $1
      ${If} $1 != "${APP_FILENAME}"
        StrCpy $0 "$0\${APP_FILENAME}"
      ${EndIf}
      StrCpy $INSTDIR $0
      ${NSD_SetText} $gusPathLink "$INSTDIR"
    FunctionEnd

    Page custom gusStartPage
  !macroend

  !macro gusInstallerProgress
    Function gusProgressShow
      ${If} $gusUpdateWindow == "1"
        !insertmacro gusProgress hero-update
        BringToFront
      ${Else}
        !insertmacro gusProgress hero-installing
      ${EndIf}
    FunctionEnd
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW gusProgressShow
  !macroend

  !macro gusInstallerDone
    Function gusDonePage
      ; Update window: no done page, start the new version right away.
      ${If} $gusUpdateWindow == "1"
        HideWindow
        Call gusLaunch
        Abort
      ${EndIf}
      ; Closing here just means: do not start now.
      !insertmacro gusAllowClose
      !insertmacro gusPageBegin
      !insertmacro gusPicture $0 hero-done 10 ${GUS_HERO_W} ${GUS_HERO_H}
      !insertmacro gusPicture $0 button-start ${GUS_BUTTON_Y} ${GUS_BUTTON_W} ${GUS_BUTTON_H}
      ${NSD_OnClick} $0 gusNext
      !insertmacro gusCentred Checkbox $gusDefaultBox ${GUS_EXTRA_Y} 190 24 "Als Standardbrowser wählen"
      SetCtlColors $gusDefaultBox 1D1D1F FFFFFF
      nsDialogs::Show
    FunctionEnd

    ; Windows does not let an app set itself as default; the person has to pick it there once.
    Function gusDoneLeave
      ${NSD_GetState} $gusDefaultBox $0
      Call gusLaunch
      ${If} $0 == ${BST_CHECKED}
        ExecShell "open" "ms-settings:defaultapps"
      ${EndIf}
    FunctionEnd

    Page custom gusDonePage gusDoneLeave
  !macroend
!else
  Var gusDeleteBox
  Var gusDeleteData

  !macro gusUninstallerStart
    !insertmacro gusCore "un."

    Function un.gusStartPage
      !insertmacro gusPageBegin
      !insertmacro gusPicture $0 hero-remove 10 ${GUS_HERO_W} ${GUS_HERO_H}
      !insertmacro gusPicture $0 button-remove ${GUS_BUTTON_Y} ${GUS_BUTTON_W} ${GUS_BUTTON_H}
      ${NSD_OnClick} $0 un.gusNext
      !insertmacro gusCentred Checkbox $gusDeleteBox ${GUS_EXTRA_Y} 204 24 "Auch Profil und Daten löschen"
      SetCtlColors $gusDeleteBox 1D1D1F FFFFFF
      nsDialogs::Show
    FunctionEnd

    Function un.gusStartLeave
      ${NSD_GetState} $gusDeleteBox $gusDeleteData
    FunctionEnd

    Function un.gusNext
      !insertmacro gusNextPage
    FunctionEnd

    UninstPage custom un.gusStartPage un.gusStartLeave
  !macroend

  !macro gusUninstallerDone
    Function un.gusDonePage
      !insertmacro gusAllowClose
      !insertmacro gusPageBegin
      !insertmacro gusPicture $0 hero-removed 10 ${GUS_HERO_W} ${GUS_HERO_H}
      !insertmacro gusPicture $0 button-close ${GUS_BUTTON_Y} ${GUS_BUTTON_W} ${GUS_BUTTON_H}
      ${NSD_OnClick} $0 un.gusNext
      nsDialogs::Show
    FunctionEnd

    ; Replaces the MUI finish page, which electron-builder always adds.
    Function un.gusSkip
      Abort
    FunctionEnd

    UninstPage custom un.gusDonePage
    !define MUI_PAGE_CUSTOMFUNCTION_PRE un.gusSkip
  !macroend
!endif
