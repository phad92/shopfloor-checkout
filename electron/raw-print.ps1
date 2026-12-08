param(
  [Parameter(Mandatory = $true)][string]$PrinterName,
  [Parameter(Mandatory = $true)][string]$Base64Payload
)

$source = @"
using System;
using System.Runtime.InteropServices;

public static class FadronRawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOC_INFO_1 {
    [MarshalAs(UnmanagedType.LPWStr)] public string DocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string OutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string DataType;
  }

  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool OpenPrinter(string printerName, out IntPtr printer, IntPtr defaults);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr printer);
  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool StartDocPrinter(IntPtr printer, int level, [In] DOC_INFO_1 document);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr printer);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr printer);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr printer);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr printer, byte[] bytes, int count, out int written);
}
"@

Add-Type -TypeDefinition $source -Language CSharp
$printer = [IntPtr]::Zero
if (-not [FadronRawPrinter]::OpenPrinter($PrinterName, [ref]$printer, [IntPtr]::Zero)) {
  throw "Could not open Windows printer '$PrinterName' (Win32 error $([Runtime.InteropServices.Marshal]::GetLastWin32Error()))."
}

$document = New-Object FadronRawPrinter+DOC_INFO_1
$document.DocName = "FadronPOS receipt"
$document.OutputFile = $null
$document.DataType = "RAW"
$bytes = [Convert]::FromBase64String($Base64Payload)

try {
  if (-not [FadronRawPrinter]::StartDocPrinter($printer, 1, $document)) { throw "StartDocPrinter failed." }
  try {
    if (-not [FadronRawPrinter]::StartPagePrinter($printer)) { throw "StartPagePrinter failed." }
    try {
      $written = 0
      if (-not [FadronRawPrinter]::WritePrinter($printer, $bytes, $bytes.Length, [ref]$written)) { throw "WritePrinter failed." }
      if ($written -ne $bytes.Length) { throw "Only $written of $($bytes.Length) receipt bytes were written." }
    } finally { [void][FadronRawPrinter]::EndPagePrinter($printer) }
  } finally { [void][FadronRawPrinter]::EndDocPrinter($printer) }
} finally { [void][FadronRawPrinter]::ClosePrinter($printer) }
