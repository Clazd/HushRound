# Makes the one PDF for Gradescope: the 4 presentation slides, then the
# supporting material (screenshots, code, evaluation, links).
#
#   powershell -ExecutionPolicy Bypass -File scripts\export-submission.ps1
#
# Needs PowerPoint. Reads docs\HamsRound-presentation.pptx and
# docs\HamsRound-supporting-material.pptx, writes docs\HamsRound-submission.pdf.
# Neither .pptx file is changed.
$ErrorActionPreference = "Stop"
$docs = Join-Path (Split-Path $PSScriptRoot -Parent) "docs"
$slides = Join-Path $docs "HamsRound-presentation.pptx"
$support = Join-Path $docs "HamsRound-supporting-material.pptx"
$pdf = Join-Path $docs "HamsRound-submission.pdf"

$app = New-Object -ComObject PowerPoint.Application
try {
  # An untitled copy of the slides, so the original file stays as it is.
  $pres = $app.Presentations.Open($slides, $true, $true, $false)
  $null = $pres.Slides.InsertFromFile($support, $pres.Slides.Count)

  $left = @()
  foreach ($s in $pres.Slides) {
    foreach ($sh in $s.Shapes) {
      if ($sh.HasTextFrame -and $sh.TextFrame.TextRange.Text -match "\[live site link\]") { $left += $s.SlideIndex }
    }
  }

  $pres.SaveAs($pdf, 32) # 32 = PDF
  $count = $pres.Slides.Count
  $pres.Close()
} finally {
  $app.Quit()
}

Write-Host "Saved $pdf ($count pages)"
if ($left.Count) {
  Write-Host ("Still says [live site link] on page(s): " + (($left | Sort-Object -Unique) -join ", ")) -ForegroundColor Yellow
  Write-Host "Put the real link in both .pptx files, then run this again." -ForegroundColor Yellow
}
