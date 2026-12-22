; Custom NSIS installer hook for Medora / Clinic Management System
; 1. Force-closes Clinic Management System.exe (/f /t) and child node.exe servers inside $INSTDIR.
; 2. Removes $INSTDIR\resources using \\?\ long-path prefix BEFORE old uninstaller runs,
;    preventing old uninstaller's un.atomicRMDir from hitting Windows MAX_PATH (260 chars)
;    and falsely reporting "Clinic Management System cannot be closed".
; 3. Overrides customRemoveFiles so future versions delete files directly without moving to %TEMP%.

!macro customCheckAppRunning
  !define _CHECK_DONE_LBL "customCheckAppDone_${__LINE__}"
  !define _CHECK_LOOP_LBL "customCheckAppLoop_${__LINE__}"
  !define _CHECK_RETRY_LBL "customCheckAppRetry_${__LINE__}"

  ; Stop any orphaned node.exe processes running from inside $INSTDIR
  ${If} $INSTDIR != ""
    nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $$_.Path -and ($$_.Path -like '$INSTDIR*') } | Stop-Process -Force"`
  ${EndIf}

  ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
  ${If} $R0 == 0
    ${If} ${isUpdated}
      Sleep 600
    ${EndIf}

    ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
    ${If} $R0 == 0
      ${_CHECK_RETRY_LBL}:
        StrCpy $R1 0

      ${_CHECK_LOOP_LBL}:
        IntOp $R1 $R1 + 1

        DetailPrint `Closing running "${PRODUCT_NAME}"...`
        nsExec::Exec `"$SYSDIR\taskkill.exe" /f /t /im "${APP_EXECUTABLE_FILENAME}"`
        ${nsProcess::KillProcess} "${APP_EXECUTABLE_FILENAME}" $R2
        ${If} $INSTDIR != ""
          nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $$_.Path -and ($$_.Path -like '$INSTDIR*') } | Stop-Process -Force"`
        ${EndIf}

        Sleep 800
        ${nsProcess::FindProcess} "${APP_EXECUTABLE_FILENAME}" $R0
        ${If} $R0 != 0
          Goto ${_CHECK_DONE_LBL}
        ${EndIf}

        ${If} $R1 < 5
          Goto ${_CHECK_LOOP_LBL}
        ${EndIf}

        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)" /SD IDCANCEL IDRETRY ${_CHECK_RETRY_LBL}
        Quit
    ${EndIf}
  ${EndIf}

  ${_CHECK_DONE_LBL}:
  !undef _CHECK_DONE_LBL
  !undef _CHECK_LOOP_LBL
  !undef _CHECK_RETRY_LBL

  ; Pre-clean deep Next.js standalone resources using \\?\ before uninstallOldVersion runs
  ; so older uninstallers never fail un.atomicRMDir on >260 char paths in %TEMP%
  !ifndef BUILD_UNINSTALLER
    ${If} $INSTDIR != ""
    ${AndIf} ${FileExists} "$INSTDIR\resources\*.*"
      nsExec::Exec `"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$INSTDIR\resources"`
    ${EndIf}
    ReadRegStr $R3 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $R3 != ""
    ${AndIf} $R3 != $INSTDIR
    ${AndIf} ${FileExists} "$R3\resources\*.*"
      nsExec::Exec `"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$R3\resources"`
    ${EndIf}
  !endif
!macroend

!macro customRemoveFiles
  ${If} $INSTDIR != ""
    ${If} ${FileExists} "$INSTDIR\resources\*.*"
      nsExec::Exec `"$SYSDIR\cmd.exe" /c rd /s /q "\\?\$INSTDIR\resources"`
    ${EndIf}
    RMDir /r "$INSTDIR"
  ${EndIf}
!macroend
