Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(WScript.ScriptFullName)
node = shell.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
shell.CurrentDirectory = root
shell.Run """" & node & """ """ & root & "\open-chat.mjs"" --no-open", 0, False
