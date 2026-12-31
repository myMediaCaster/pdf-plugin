# PDF viewer: a myMediaCaster plugin

Opens PDF files in [myMediaCaster](https://staging.mymediacaster.com/): page by page on the phone or laptop, and sharp
on the TV. It turns pages into PNG images on demand with [PDF.js](https://mozilla.github.io/pdf.js/).

It is the reference plugin for the [myMediaCaster plugin SDK](https://github.com/myMediaCaster/sdk): about 100 lines on
top of PDF.js, implementing the `mmc.document-converter/1` interface.

- **Manifest:** [`mymediacaster-plugin.json`](mymediacaster-plugin.json): handles `.pdf` / `application/pdf`, outputs PNG
  (WebP and JPEG on request).
- **Code:** [`plugin.js`](plugin.js).
  - It reads the file in ranges (`PDFDataRangeTransport`), so a large PDF isn't loaded whole.
  - It renders each page at the size asked for: a thumbnail, the screen, or the TV (as wide as the TV, at most 3840 px).
- **Hosted at:** `https://mymediacaster.github.io/pdf-plugin/` (GitHub Pages, which sends the CORS header the app needs
  to read the manifest).

## What it doesn't do (yet)

- Password-protected PDFs: they report `code: 'password'`, and the app says so.
- Text selection, search, links, forms, annotations: this is a viewer.
- JavaScript in PDFs: off (`enableScripting: false`, `isEvalSupported: false`).

## Develop

```sh
node ../sdk/tools/dev-server.mjs . 8800
```

- In the SDK harness: `http://localhost:8801/harness/?manifest=http://127.0.0.1:8800/mymediacaster-plugin.json`.
- In the app: open it with `?plugin=http://127.0.0.1:8800/mymediacaster-plugin.json`.

`sdk/mmc-plugin.js` is a copy of the SDK's file. Keep it identical.

## Licences

- This plugin: Apache-2.0 (`LICENSE`).
- PDF.js 6.5.438, legacy build, in `vendor/pdfjs/`: Apache-2.0.
- Its image decoders in `vendor/pdfjs/wasm/` come with their own licences there:
  - OpenJPEG (BSD-2-Clause);
  - the PDFium JBIG2 decoder (BSD-3-Clause);
  - qcms (MIT).
- The SDK copy in `sdk/`: MIT.
