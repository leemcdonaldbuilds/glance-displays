; Extra page for the Glance installer: three choices with pictures, shown once the files
; are copied and before the last page. Tauri's installer script includes this file and
; calls the NSIS_HOOK_ macros in it. The pictures come from tools/installer/art.py.
;
; The choices are written to install-choices.json beside the app's settings. Glance reads
; that file the first time it runs, applies it and deletes it. Nothing here touches the
; registry, so "Start when I sign in" stays in step with the switch in Settings.

; Tauri includes this file before it defines BUNDLEID, so the id is spelled out here.
; It must match "identifier" in tauri.conf.json.
!define GL_ID "app.glance.displays"
!define GL_DIR "${__FILEDIR__}"

!include nsDialogs.nsh
!include LogicLib.nsh

Var GlStart
Var GlHold
Var GlUpdates
Var GlPic
Var GlBmp1
Var GlBmp2
Var GlBmp3

!macro GL_CARD X FILE TITLE TEXT CHECKVAR BMPVAR
  File "/oname=$PLUGINSDIR\${FILE}" "${GL_DIR}\${FILE}"
  ${NSD_CreateBitmap} ${X} 0 96u 60u ""
  Pop $GlPic
  ${NSD_SetStretchedImage} $GlPic "$PLUGINSDIR\${FILE}" ${BMPVAR}
  ${NSD_CreateCheckbox} ${X} 65u 96u 11u "${TITLE}"
  Pop ${CHECKVAR}
  ${NSD_Check} ${CHECKVAR}
  ${NSD_CreateLabel} ${X} 78u 96u 46u "${TEXT}"
  Pop $GlPic
!macroend

!macro GL_BOOL CHECKVAR OUT
  ${NSD_GetState} ${CHECKVAR} ${OUT}
  ${If} ${OUT} == ${BST_CHECKED}
    StrCpy ${OUT} "true"
  ${Else}
    StrCpy ${OUT} "false"
  ${EndIf}
!macroend

; The two functions sit inside the hook macro on purpose. Tauri includes this file near the
; top of its script, before it declares $PassiveMode and $UpdateMode, and NSIS reads a
; variable it has not met yet as plain text. The macro is expanded further down, where
; they exist.
!macro NSIS_HOOK_PREFINISHPAGE
  Function GlanceChoices
    ; Silent and unattended installs get the defaults, and so does an update over a copy
    ; that already has settings.
    ${If} $PassiveMode = 1
    ${OrIf} $UpdateMode = 1
      Abort
    ${EndIf}
    IfFileExists "$APPDATA\${GL_ID}\glance.json" 0 +2
      Abort

    !insertmacro MUI_HEADER_TEXT "Make it yours" "Three choices before you start. All of them can be changed later in Settings."
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    InitPluginsDir
    !insertmacro GL_CARD 0 "choice-start.bmp" "Start when I sign in" "Glance waits in the tray, so shortcuts and suggestions work straight away." $GlStart $GlBmp1
    !insertmacro GL_CARD 102u "choice-hold.bmp" "Hold my layout" "When a screen turns on or is plugged in, Glance keeps your layout and asks what to do." $GlHold $GlBmp2
    !insertmacro GL_CARD 204u "choice-updates.bmp" "Tell me about updates" "Glance asks GitHub once a day and sends nothing about you. It installs one only when you say so." $GlUpdates $GlBmp3
    nsDialogs::Show
    ${NSD_FreeImage} $GlBmp1
    ${NSD_FreeImage} $GlBmp2
    ${NSD_FreeImage} $GlBmp3
  FunctionEnd

  Function GlanceChoicesLeave
    !insertmacro GL_BOOL $GlStart $1
    !insertmacro GL_BOOL $GlHold $2
    !insertmacro GL_BOOL $GlUpdates $3
    CreateDirectory "$APPDATA\${GL_ID}"
    FileOpen $0 "$APPDATA\${GL_ID}\install-choices.json" w
    FileWrite $0 '{"autostart":$1,"hold":$2,"updates":$3}'
    FileClose $0
  FunctionEnd

  Page custom GlanceChoices GlanceChoicesLeave
!macroend
