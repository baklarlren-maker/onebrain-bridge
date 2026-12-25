Set WshShell = CreateObject("WScript.Shell")
Set Fso = CreateObject("Scripting.FileSystemObject")
RootDir = Fso.GetParentFolderName(Fso.GetParentFolderName(WScript.ScriptFullName))
ElectronExe = RootDir & "\node_modules\electron\dist\electron.exe"
MainEntry = RootDir & "\out\main\index.js"
WshShell.CurrentDirectory = RootDir
WshShell.Run """" & ElectronExe & """ """ & MainEntry & """", 1, False
