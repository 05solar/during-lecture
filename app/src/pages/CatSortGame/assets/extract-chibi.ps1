param([Parameter(Mandatory=$true)][string]$SourceA, [Parameter(Mandatory=$true)][string]$SourceB)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.IO;
public static class ChibiAtlasExtractor {
  public static void Extract(string source, string destination, int start) {
    string[] names = { "ginger", "cream", "slate", "rose", "sage", "lilac", "cocoa", "sky", "tuxedo", "calico" };
    string[] poses = { "idle", "blink", "crouch", "jump", "land", "happy" };
    using (var sheet = new Bitmap(source)) {
      Console.WriteLine("Atlas " + sheet.Width + "x" + sheet.Height + ", corner alpha " + sheet.GetPixel(0,0).A);
      // Generated rows drift slightly from an exact grid. Cut through the actual
      // transparent gutter so paws from the preceding row never enter a sprite.
      int[] rowEdges = new int[6]; rowEdges[5] = sheet.Height;
      for (int edge = 1; edge < 5; edge++) {
        int nominal = edge * sheet.Height / 5, best = nominal, bestCount = int.MaxValue;
        int radius = sheet.Height / 35;
        for (int y = nominal-radius; y <= nominal+radius; y++) {
          int count = 0;
          for (int x = 0; x < sheet.Width; x++) if (sheet.GetPixel(x,y).A > 64) count++;
          if (count < bestCount || (count == bestCount && Math.Abs(y-nominal) < Math.Abs(best-nominal))) {
            bestCount = count; best = y;
          }
        }
        rowEdges[edge] = best;
      }
      Console.WriteLine("Row boundaries: " + string.Join(",", rowEdges));
      for (int row = 0; row < 5; row++) {
        var crops = new Rectangle[6];
        int[] columnEdges = new int[7]; columnEdges[6] = sheet.Width;
        for (int edge = 1; edge < 6; edge++) {
          int nominal = edge * sheet.Width / 6, best = nominal, bestCount = int.MaxValue;
          for (int x = nominal-30; x <= nominal+30; x++) {
            int count = 0;
            for (int y = rowEdges[row]; y < rowEdges[row+1]; y++) if (sheet.GetPixel(x,y).A > 64) count++;
            if (count < bestCount || (count == bestCount && Math.Abs(x-nominal) < Math.Abs(best-nominal))) {
              bestCount = count; best = x;
            }
          }
          columnEdges[edge] = best;
        }
        int maxWidth = 0, maxHeight = 0;
        for (int col = 0; col < 6; col++) {
          int ox = columnEdges[col], oy = rowEdges[row];
          int cw = columnEdges[col+1] - ox, ch = rowEdges[row+1] - oy;
          int minX = cw, minY = ch, maxX = -1, maxY = -1;
          for (int y = 0; y < ch; y++) for (int x = 0; x < cw; x++) {
            if (sheet.GetPixel(ox+x, oy+y).A <= 32) continue;
            minX = Math.Min(minX,x); minY = Math.Min(minY,y); maxX = Math.Max(maxX,x); maxY = Math.Max(maxY,y);
          }
          if (maxX < minX) throw new Exception("Missing pose " + row + "/" + col);
          crops[col] = new Rectangle(ox+minX,oy+minY,maxX-minX+1,maxY-minY+1);
          maxWidth = Math.Max(maxWidth,crops[col].Width); maxHeight = Math.Max(maxHeight,crops[col].Height);
        }
        // One scale for all poses of a cat: crouching stays shorter than standing.
        float scale = Math.Min(176f / maxWidth, 176f / maxHeight);
        for (int col = 0; col < 6; col++) using (var output = new Bitmap(192,192,PixelFormat.Format32bppArgb)) {
          using (var graphics = Graphics.FromImage(output)) {
            graphics.Clear(Color.Transparent);
            graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
            graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
            var crop = crops[col];
            float w = crop.Width*scale, h = crop.Height*scale;
            graphics.DrawImage(sheet,new RectangleF((192-w)/2,184-h,w,h),crop,GraphicsUnit.Pixel);
          }
          output.Save(Path.Combine(destination,names[start+row]+"-"+poses[col]+".png"),ImageFormat.Png);
        }
        Console.WriteLine(names[start+row] + ": six aligned poses");
      }
    }
  }
}
'@
$taskFrames = Join-Path $PSScriptRoot 'chibi'
New-Item -ItemType Directory -Path $taskFrames -Force | Out-Null
Copy-Item -LiteralPath $SourceA -Destination (Join-Path $taskFrames 'atlas-a.png') -Force
Copy-Item -LiteralPath $SourceB -Destination (Join-Path $taskFrames 'atlas-b.png') -Force
[ChibiAtlasExtractor]::Extract((Join-Path $taskFrames 'atlas-a.png'),$taskFrames,0)
[ChibiAtlasExtractor]::Extract((Join-Path $taskFrames 'atlas-b.png'),$taskFrames,5)
