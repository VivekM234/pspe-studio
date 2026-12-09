export interface NewDocParams {
  name: string;
  width: number;
  height: number;
  dpi: number;
  background: 'white' | 'black' | 'transparent';
}

export const psScripts = {
  createDocument(params: NewDocParams): string {
    const safeName = params.name.replace(/"/g, '\\"');
    const fill =
      params.background === 'transparent'
        ? 'DocumentFill.TRANSPARENT'
        : params.background === 'black'
          ? 'DocumentFill.BACKGROUNDCOLOR'
          : 'DocumentFill.WHITE';
    return `
      app.documents.add(${params.width}, ${params.height}, ${params.dpi}, "${safeName}", NewDocumentMode.RGB, ${fill});
      app.echoToOE("doc-created");
    `.trim();
  },

  getDocumentInfo(): string {
    return `
      if (app.documents.length === 0) {
        app.echoToOE(JSON.stringify({ hasDoc: false }));
      } else {
        var d = app.activeDocument;
        var layers = [];
        for (var i = 0; i < d.layers.length; i++) {
          layers.push({ name: d.layers[i].name, visible: d.layers[i].visible });
        }
        app.echoToOE(JSON.stringify({
          hasDoc: true,
          name: d.name,
          width: d.width,
          height: d.height,
          activeLayer: d.activeLayer ? d.activeLayer.name : null,
          layers: layers
        }));
      }
    `.trim();
  },

  applyFrequencySeparation(blurRadius = 6): string {
    return `
      if (app.documents.length > 0) {
        var doc = app.activeDocument;
        var base = doc.activeLayer;
        var low = base.duplicate();
        low.name = "Low Frequency (Color & Tone)";
        doc.activeLayer = low;
        low.applyGaussianBlur(${blurRadius});

        var high = base.duplicate();
        high.name = "High Frequency (Texture)";
        high.move(low, ElementPlacement.PLACEBEFORE);
        high.blendMode = BlendMode.LINEARLIGHT;
        doc.activeLayer = high;
        high.applyHighPass(${blurRadius});
        app.echoToOE("freq-sep-done");
      }
    `.trim();
  },

  createDodgeAndBurnLayer(): string {
    return `
      if (app.documents.length > 0) {
        var doc = app.activeDocument;
        var layer = doc.artLayers.add();
        layer.name = "Dodge & Burn (50% Gray)";
        layer.blendMode = BlendMode.SOFTLIGHT;
        var c = new SolidColor();
        c.rgb.red = 128; c.rgb.green = 128; c.rgb.blue = 128;
        doc.selection.selectAll();
        doc.selection.fill(c);
        doc.selection.deselect();
        app.echoToOE("dodge-burn-done");
      }
    `.trim();
  },

  flattenAndExportPng(): string {
    return `
      if (app.documents.length > 0) {
        app.activeDocument.saveToOE("png");
      } else {
        app.echoToOE("no-doc");
      }
    `.trim();
  },

  resizeAndExport(width: number, height: number, format: 'png' | 'jpg' | 'webp' | 'psd', quality = 0.9): string {
    const fmt = format === 'jpg' ? `jpg:${quality}` : format === 'webp' ? `webp:${quality}` : format;
    return `
      if (app.documents.length > 0) {
        var d = app.activeDocument;
        d.resizeImage(UnitValue(${width}, "px"), UnitValue(${height}, "px"));
        d.saveToOE("${fmt}");
      }
    `.trim();
  },

  closeActiveDocumentNoSave(): string {
    return `
      if (app.documents.length > 0) {
        app.activeDocument.close(SaveOptions.DONOTSAVECHANGES);
      }
    `.trim();
  },
};
