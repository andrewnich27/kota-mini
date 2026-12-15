# Membuat pc/KotaMini.exe memakai compiler C# bawaan Windows. Jalankan: powershell -ExecutionPolicy Bypass -File pc\build.ps1
# -Sdk = folder isi paket NuGet Microsoft.Web.WebView2 (kalau kosong, diunduh dari nuget.org)
param([string]$Sdk)
$ErrorActionPreference = 'Stop'
$version = '1.0.4402.50'
if (-not $Sdk) {
  $Sdk = Join-Path $env:TEMP "webview2-$version"
  if (-not (Test-Path $Sdk)) {
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile "$Sdk.zip" -UseBasicParsing
    Expand-Archive "$Sdk.zip" $Sdk
  }
}
$core = "$Sdk\lib\net462\Microsoft.Web.WebView2.Core.dll"
$forms = "$Sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll"
$loader = "$Sdk\build\native\x64\WebView2Loader.dll"
foreach ($f in $core, $forms, $loader) {
  $sig = Get-AuthenticodeSignature $f
  if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw "Tanda tangan Microsoft tidak sah: $f" }
}
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 `
  "/out:$PSScriptRoot\KotaMini.exe" "/win32icon:$PSScriptRoot\..\ikon\kota-mini.ico" "/win32manifest:$PSScriptRoot\app.manifest" `
  "/reference:$core" "/reference:$forms" "/resource:$core,Microsoft.Web.WebView2.Core.dll" "/resource:$forms,Microsoft.Web.WebView2.WinForms.dll" "/resource:$loader,WebView2Loader.dll" `
  /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "$PSScriptRoot\KotaMini.cs"
if ($LASTEXITCODE) { throw 'Gagal dikompilasi' }
Get-Item "$PSScriptRoot\KotaMini.exe" | Select-Object Name, Length
