/**
 * PDF viewer plugin for myMediaCaster (interface mmc.document-converter/1).
 *
 * Opens a PDF with PDF.js and renders pages to PNG (or WebP/JPEG when asked) on request, at the size the
 * host asks for: a thumbnail, this screen, or the TV. The file is read in ranges (PDFDataRangeTransport),
 * so a large PDF isn't loaded into memory whole.
 */
import { MMC, fitBox, canvasToBlob } from './sdk/mmc-plugin.js';
import * as pdfjs from './vendor/pdfjs/pdf.min.mjs';

const base = new URL('./vendor/pdfjs/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;

const CSS_PX_PER_PT = 96 / 72;

/** Reads the File in the byte ranges PDF.js asks for. */
class FileRange extends pdfjs.PDFDataRangeTransport {
    constructor(file) {
        super(file.size, null);
        this.file = file;
    }

    requestDataRange(begin, end) {
        this.file.slice(begin, end).arrayBuffer().then((b) => this.onDataRange(begin, new Uint8Array(b)));
    }
}

// What this plugin is. The app reads it through the SDK when it loads this page: no manifest file, no CORS.
const manifest = {
    id: 'com.mymediacaster.pdf',
    name: 'PDF viewer',
    version: '1.1.2',
    description: 'Shows PDF documents page by page, on this device and on the TV. Built on PDF.js.',
    author: 'myMediaCaster',
    license: 'Apache-2.0',
    homepage: 'https://mymediacaster.github.io/pdf-plugin/', // the About link in the app: this page
    icon: 'icon.svg',
    category: 'document',
    interface: 'mmc.document-converter/1',
    handles: { extensions: ['pdf'], mimeTypes: ['application/pdf', 'application/x-pdf'] },
    outputs: ['image/png', 'image/webp', 'image/jpeg']
};

MMC.documentConverter({
    manifest,
    async open(file, { progress }) {
        const task = pdfjs.getDocument({
            range: new FileRange(file),
            length: file.size,
            disableAutoFetch: true,
            disableStream: true,
            cMapUrl: `${base}cmaps/`,
            cMapPacked: true,
            standardFontDataUrl: `${base}standard_fonts/`,
            wasmUrl: `${base}wasm/`,
            iccUrl: `${base}iccs/`,
            isEvalSupported: false,
            enableScripting: false
        });
        task.onProgress = ({ loaded, total }) => progress(loaded, total || file.size);
        let pdf;
        try {
            pdf = await task.promise;
        } catch (e) {
            if (e && e.name === 'PasswordException') throw Object.assign(new Error('This PDF is password protected'), { code: 'password' });
            throw Object.assign(new Error(`Can't open this PDF: ${e && e.message}`), { code: 'unreadable' });
        }
        let title = null;
        try {
            const meta = await pdf.getMetadata();
            title = (meta.info && meta.info.Title && String(meta.info.Title).trim()) || null;
        } catch (e) { /* no metadata */ }

        const pages = new Map(); // page number -> Promise<PDFPageProxy> (kept small)
        const page = (i) => {
            if (!pages.has(i)) {
                pages.set(i, pdf.getPage(i + 1));
                while (pages.size > 8) {
                    const [k, p] = pages.entries().next().value;
                    pages.delete(k);
                    p.then((pg) => pg.cleanup(), () => {});
                }
            }
            return pages.get(i);
        };

        const render = async (i, { maxWidth, maxHeight, type = 'image/png', quality = 0.92 }) => {
            const pg = await page(i);
            const unit = pg.getViewport({ scale: 1 });
            const fit = fitBox(unit.width, unit.height, { maxWidth, maxHeight });
            const viewport = pg.getViewport({ scale: fit.scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            try {
                // 'print': the display intent paces itself with requestAnimationFrame, which never fires in a plugin
                // frame (it's off screen). Print draws in one go, with plain promises.
                await pg.render({ canvas, viewport, background: '#ffffff', intent: 'print' }).promise;
                return await canvasToBlob(canvas, /^image\/(png|webp|jpeg)$/.test(type) ? type : 'image/png', quality);
            } finally {
                canvas.width = canvas.height = 0; // frees the pixels now, not at the next GC
            }
        };

        return {
            pageCount: pdf.numPages,
            title,
            async pageSize(i) {
                const vp = (await page(i)).getViewport({ scale: 1 });
                return { width: Math.round(vp.width * CSS_PX_PER_PT), height: Math.round(vp.height * CSS_PX_PER_PT) };
            },
            render,
            thumbnail: (i, box) => render(i, box),
            async close() {
                pages.clear();
                await pdf.destroy();
            }
        };
    }
});
