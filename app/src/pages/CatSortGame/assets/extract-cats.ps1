# Mechanical extraction only: preserve generated RGBA artwork, align six sprites to a shared baseline.
param([Parameter(Mandatory=$true)][string]$Source)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.IO;
public static class CatSpriteExtractor {
  public static void Extract(string source, string destination) {
    string[] names = { "ginger", "cream", "slate", "rose", "sage", "lilac" };
    using (var sheet = new Bitmap(source)) {
      int cw = sheet.Width / 3, ch = sheet.Height / 2;
      for (int i = 0; i < 6; i++) {
        int ox = (i % 3) * cw, oy = (i / 3) * ch;
        int minX = cw, minY = ch, maxX = -1, maxY = -1;
        for (int y = 0; y < ch; y++) for (int x = 0; x < cw; x++) {
          if (sheet.GetPixel(ox+x, oy+y).A <= 16) continue;
          minX = Math.Min(minX, x); minY = Math.Min(minY, y);
          maxX = Math.Max(maxX, x); maxY = Math.Max(maxY, y);
        }
        if (maxX < minX) throw new Exception("Empty sprite " + names[i]);
        var crop = new Rectangle(ox+minX, oy+minY, maxX-minX+1, maxY-minY+1);
        using (var output = new Bitmap(256, 256, PixelFormat.Format32bppArgb)) {
          using (var graphics = Graphics.FromImage(output)) {
            graphics.Clear(Color.Transparent);
            graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
            graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
            float scale = Math.Min(232f / crop.Width, 240f / crop.Height);
            float width = crop.Width * scale, height = crop.Height * scale;
            graphics.DrawImage(sheet, new RectangleF((256-width)/2, 248-height, width, height), crop, GraphicsUnit.Pixel);
          }
          output.Save(Path.Combine(destination, names[i]+".png"), ImageFormat.Png);
        }
        Console.WriteLine(names[i] + " " + crop);
      }
    }
  }
}
'@
$taskAssetDir = $PSScriptRoot
Copy-Item -LiteralPath $Source -Destination (Join-Path $taskAssetDir 'cats-sheet.png') -Force
[CatSpriteExtractor]::Extract((Join-Path $taskAssetDir 'cats-sheet.png'), $taskAssetDir)
