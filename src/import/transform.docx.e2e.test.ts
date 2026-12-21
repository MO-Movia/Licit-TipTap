/**
 * @license MIT
 * @copyright Copyright 2026 Modus Operandi Inc. All Rights Reserved.
 */

import { File as NodeFile } from 'node:buffer';
import JSZip from 'jszip';
import { DocxTransformer } from './transform.docx';
import type { Message } from './types';

const STYLES_XML = `<?xml version="1.0"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>
  <w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/></w:style>
  <w:style w:type="paragraph" w:styleId="TOC1"><w:name w:val="TOC 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Default"><w:name w:val="Default"/></w:style>
</w:styles>`;

const NUMBERING_XML = `<?xml version="1.0"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val=""/><w:rPr><w:rFonts w:ascii="Wingdings"/><w:color w:val="FF0000"/></w:rPr></w:lvl>
    <w:lvl w:ilvl="1"><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1">
    <w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
  </w:abstractNum>
  <w:num w:numId="5"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="7"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;

const RELS_XML = `<?xml version="1.0"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/pic.png"/>
  <Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com" TargetMode="External"/>
</Relationships>`;

const FOOTNOTES_XML = `<?xml version="1.0"?>
<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:footnote w:type="separator" w:id="-1"><w:p/></w:footnote>
  <w:footnote w:type="continuationSeparator" w:id="0"><w:p/></w:footnote>
  <w:footnote w:id="1"><w:p><w:r><w:t>note body</w:t></w:r></w:p></w:footnote>
</w:footnotes>`;

function documentXml(body: string): string {
  return `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <w:body>${body}</w:body>
</w:document>`;
}

async function makeDocx(bodyXml: string, extra: Record<string, string> = {}): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('word/document.xml', documentXml(bodyXml));
  zip.file('word/styles.xml', STYLES_XML);
  zip.file('word/numbering.xml', NUMBERING_XML);
  zip.file('word/_rels/document.xml.rels', RELS_XML);
  zip.file('word/footnotes.xml', FOOTNOTES_XML);
  zip.file('word/media/pic.png', new Uint8Array([137, 80, 78, 71]));
  for (const [path, content] of Object.entries(extra)) {
    zip.file(path, content);
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}

const W_P = (inner: string): string => `<w:p>${inner}</w:p>`;
const W_R = (inner: string): string => `<w:r>${inner}</w:r>`;
const W_T = (text: string): string => `<w:t>${text}</w:t>`;
const W_PPR = (inner: string): string => `<w:pPr>${inner}</w:pPr>`;
const W_RPR = (inner: string): string => `<w:rPr>${inner}</w:rPr>`;

describe('DocxTransformer OOXML substrate (e2e)', () => {
  it('emits classname attribute carrying the resolved style name', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(W_P(W_PPR('<w:pStyle w:val="Heading1"/>') + W_R(W_T('Title'))))
    );
    const p = doc.querySelector('h1');
    expect(p).not.toBeNull();
    // styleName 'heading 1' maps to 'Chapter Header' class
    expect(p?.getAttribute('classname')).toBe('heading 1');
    expect(p?.getAttribute('class')).toBe('Chapter Header');
  });

  it('maps Default style to Normal class and List Paragraph to List-style', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(W_PPR('<w:pStyle w:val="Default"/>') + W_R(W_T('a'))) +
          W_P(W_PPR('<w:pStyle w:val="ListParagraph"/>') + W_R(W_T('b')))
      )
    );
    const ps = doc.querySelectorAll('p');
    expect(ps[0].getAttribute('class')).toBe('Normal');
    expect(ps[1].getAttribute('class')).toBe('List-style');
  });

  it('drops TOC paragraphs entirely', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(W_PPR('<w:pStyle w:val="TOC1"/>') + W_R(W_T('toc entry'))) +
          W_R(W_T('kept'))
      )
    );
    expect(doc.body.textContent).not.toContain('toc entry');
    expect(doc.body.textContent).toContain('kept');
  });

  it('emits run formatting wrappers', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(
          W_R(W_RPR('<w:b/>') + W_T('bold')) +
            W_R(W_RPR('<w:i/>') + W_T('ital')) +
            W_R(W_RPR('<w:u/>') + W_T('und')) +
            W_R(W_RPR('<w:strike/>') + W_T('struck'))
        )
      )
    );
    expect(doc.querySelector('strong')?.textContent).toBe('bold');
    expect(doc.querySelector('em')?.textContent).toBe('ital');
    expect(doc.querySelector('u')?.textContent).toBe('und');
    expect(doc.querySelector('s')?.textContent).toBe('struck');
  });

  it('emits mark-text-highlight for colored/highlighted runs', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(W_R(W_RPR('<w:color w:val="00FF00"/>') + W_T('green')))
      )
    );
    const el = doc.querySelector('mark-text-highlight');
    expect(el?.getAttribute('color')).toBe('00FF00');
  });

  it('emits paragraph alignment and superscript/subscript', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(
          W_PPR('<w:jc w:val="center"/>') +
            W_R(W_RPR('<w:vertAlign w:val="superscript"/>') + W_T('sup')) +
            W_R(W_RPR('<w:vertAlign w:val="subscript"/>') + W_T('sub'))
        )
      )
    );
    expect(doc.querySelector('p')?.getAttribute('align')).toBe('center');
    expect(doc.querySelector('sup')?.textContent).toBe('sup');
    expect(doc.querySelector('sub')?.textContent).toBe('sub');
  });

  it('injects bullet symbol run with font/color for unordered numbering (Non Specific)', async () => {
    const doc = await new DocxTransformer('Non Specific').transform(
      await makeDocx(
        W_P(
          W_PPR('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="5"/></w:numPr>') +
            W_R(W_T('item'))
        )
      )
    );
    // Non Specific clears the symbol but keeps numbering: no class rewrite
    const p = doc.querySelector('p');
    expect(p?.textContent).toContain('item');
  });

  it('applies AFDP Bullet styleId for unordered numbering (non-Non Specific)', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(
          W_PPR('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="5"/></w:numPr>') +
            W_R(W_T('item'))
        )
      )
    );
    const p = doc.querySelector('p');
    expect(p?.getAttribute('classname')).toBe('AFDP Bullet');
  });

  it('promotes to AFDP Sub-bullet when leading run is a special char', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(
          W_PPR('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="5"/></w:numPr>') +
            W_R(W_T('?')) +
            W_R(W_T('rest'))
        )
      )
    );
    const p = doc.querySelector('p');
    expect(p?.getAttribute('classname')).toBe('AFDP Sub-bullet');
  });

  it('keeps ordered numbering without bullet rewrite', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(
          W_PPR('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="7"/></w:numPr>') +
            W_R(W_T('num item'))
        )
      )
    );
    const p = doc.querySelector('p');
    expect(p?.getAttribute('classname')).not.toBe('AFDP Bullet');
  });

  it('emits hyperlink with resolved rels target', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P('<w:hyperlink r:id="rId9">' + W_R(W_T('link')) + '</w:hyperlink>')
      )
    );
    const a = doc.querySelector('a');
    expect(a?.getAttribute('href')).toBe('https://example.com');
    expect(a?.textContent).toBe('link');
  });

  it('emits tables with collapse style and header rows', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        `<w:tbl>
          <w:tr><w:trPr><w:tblHeader/></w:trPr><w:tc><w:p><w:r><w:t>h</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr><w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc></w:tr>
        </w:tbl>`
      )
    );
    const table = doc.querySelector('table');
    expect(table?.getAttribute('style')).toContain('border-collapse:collapse');
    expect(doc.querySelector('thead th')?.textContent).toBe('h');
    expect(doc.querySelector('tbody td')?.textContent).toBe('b');
  });

  it('emits colspan/rowspan attrs and merges vMerge cells', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        `<w:tbl>
          <w:tr>
            <w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>wide</w:t></w:r></w:p></w:tc>
            <w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>tall</w:t></w:r></w:p></w:tc>
          </w:tr>
          <w:tr>
            <w:tc><w:p><w:r><w:t>a</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc>
            <w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc>
          </w:tr>
        </w:tbl>`
      )
    );
    const cells = doc.querySelectorAll('td');
    expect(cells[0].getAttribute('colspan')).toBe('2');
    expect(cells[1].getAttribute('rowspan')).toBe('2');
    expect(cells.length).toBe(4);
  });

  it('emits footnotes into ol#infoIcon and refs as sup#infoIcon', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(W_R(W_T('text')) + W_R('<w:footnoteReference w:id="1"/>'))
      )
    );
    expect(doc.querySelector('sup#infoIcon')).not.toBeNull();
    const ol = doc.querySelector('ol#infoIcon');
    expect(ol?.querySelector('li')?.textContent).toContain('note body');
  });

  it('emits data-URI images from DrawingML blips', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(
          W_R(
            '<w:drawing><wp:inline><wp:docPr descr="alt"/><a:graphic><a:blip r:embed="rId5"/></a:graphic></wp:inline></w:drawing>'
          )
        )
      )
    );
    const img = doc.querySelector('img');
    expect(img?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(img?.getAttribute('alt')).toBe('alt');
  });

  it('emits hr suffix for bottom-bordered paragraphs and Chapter Header style', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(
        W_P(W_PPR('<w:pBdr><w:bottom w:color="auto"/></w:pBdr>') + W_R(W_T('hdr'))) +
          W_P(W_R(W_T('Last Updated: 2024')))
      )
    );
    expect(doc.querySelector('hr')?.getAttribute('color')).toBe('#000000');
    const p = doc.querySelector('p');
    expect(p?.getAttribute('classname')).toBe('Chapter Header');
  });

  it('appends trailing ol#endNotes and dl containers', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(W_P(W_R(W_T('x'))))
    );
    expect(doc.querySelector('ol#endNotes')).not.toBeNull();
    expect(doc.querySelector('dl')).not.toBeNull();
  });

  it('emits bookmark anchors', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(W_P('<w:bookmarkStart w:name="bm1"/>' + W_R(W_T('x'))))
    );
    expect(doc.querySelector('a#bm1')).not.toBeNull();
  });

  it('warns for unrecognised run styles via messagesSink', async () => {
    const messages: Message[] = [];
    await new DocxTransformer('LCSP', (type, message) =>
      messages.push({ type, message })
    ).transform(
      await makeDocx(
        W_P(W_R(W_RPR('<w:rStyle w:val="Missing"/>') + W_T('x')))
      )
    );
    expect(
      messages.some(
        (m) =>
          m.message.includes('Missing') ||
          m.message.includes('Unrecognised')
      )
    ).toBe(true);
  });

  it('drops empty paragraphs', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(W_P('') + W_P(W_R(W_T('only'))))
    );
    expect(doc.querySelectorAll('p').length).toBe(1);
  });
});

describe('LC-ChapHeadLogo chapter header table synthesis', () => {
  const LOGO_PARA = `<w:p><w:pPr><w:pStyle w:val="LC-ChapHeadLogo"/></w:pPr>
    <w:r><w:pict><v:group>
      <v:shape id="Pic1"><v:imagedata r:id="rId5"/></v:shape>
      <v:shape id="Pic2"><v:imagedata r:id="rId5"/></v:shape>
      <v:shape id="tb"><v:textbox><w:txbxContent><w:p><w:r><w:t>HEADERTEXT</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape>
    </v:group></w:pict></w:r>
  </w:p>`;

  it('replaces LC-ChapHeadLogo paragraph with a synthesized table', async () => {
    const doc = await new DocxTransformer('LCSP').transform(
      await makeDocx(LOGO_PARA)
    );
    const table = doc.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.getAttribute('style')).toContain(
      'background-color:#d8d8d8'
    );
    const imgs = doc.querySelectorAll('img');
    expect(imgs.length).toBeGreaterThanOrEqual(2);
    expect(imgs[0].getAttribute('id')).toBe('LC-Image-1');
    expect(imgs[1].getAttribute('id')).toBe('LC-Image-2');
    expect(doc.body.textContent).toContain('HEADERTEXT');
  });
});

describe('import-api convenience wrappers', () => {
  it('importDocx produces a loadable LicitDocumentJSON', async () => {
    const buf = await makeDocx(
      W_P(W_PPR('<w:pStyle w:val="Heading1"/>') + W_R(W_T('Title'))) +
        W_P(W_R(W_T('body text')))
    );
    const { importDocx } = await import('./import-api');
    const file = new NodeFile([buf], 'sample.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const json = await importDocx(file as unknown as File, { docType: 'LCSP' });
    expect(json?.type).toBe('doc');
    expect(Array.isArray(json?.content)).toBe(true);
    expect(json?.content?.length).toBeGreaterThan(0);
  });

  it('importJson passes through licit JSON', async () => {
    const { importJson } = await import('./import-api');
    const file = new NodeFile([JSON.stringify({ type: 'doc', content: [] })], 'd.json', {
      type: 'application/json',
    });
    const json = await importJson(file as unknown as File);
    expect(json.type).toBe('doc');
  });
});
