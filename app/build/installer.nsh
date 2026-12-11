; Registers Gusearch as a browser Windows can offer under "Default apps" (per user, no admin rights needed).
; Windows 10/11 still ask the person to pick it in Settings once; the app cannot force that choice.
!macro customInstall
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
!macroend

!macro customUnInstall
  DeleteRegValue HKCU "Software\RegisteredApplications" "Gusearch"
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Gusearch"
  DeleteRegKey HKCU "Software\Classes\GusearchURL"
  DeleteRegKey HKCU "Software\Classes\GusearchHTML"
!macroend
