/* =========================================================
   Quotation PDF builder — draws a real A4 PDF with jsPDF
   (sharp text, proper page breaks, table header repeats).
   Used by index.html; also runnable in Node for testing.
   ========================================================= */
(function (root) {
  const PAGE_W = 210, PAGE_H = 297, M = 14;           // A4 in mm, side margin
  const BOTTOM = PAGE_H - 16;                          // keep clear of footer
  const GRAY = [107, 114, 128], DARK = [17, 24, 39], BODY = [31, 41, 55], LINE = [229, 231, 235];

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = parseInt(m ? m[1] : '1e4a95', 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  /**
   * opts: { jsPDF, q, settings, calc, money, inWords, fmtDate, fonts: {regular, bold} (base64 TTF, optional) }
   * returns the jsPDF document
   */
  function build(opts) {
    const { jsPDF, q, settings: s, calc, money, inWords, fmtDate, fonts } = opts;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

    // --- font: Noto Sans (has ₹) or fall back to Helvetica with "Rs."
    let F = 'helvetica', unicode = false;
    if (fonts && fonts.regular && fonts.bold) {
      try {
        doc.addFileToVFS('NotoSans-Regular.ttf', fonts.regular); doc.addFont('NotoSans-Regular.ttf', 'Noto', 'normal');
        doc.addFileToVFS('NotoSans-Bold.ttf', fonts.bold); doc.addFont('NotoSans-Bold.ttf', 'Noto', 'bold');
        F = 'Noto'; unicode = true;
      } catch (e) { F = 'helvetica'; }
    }
    const T = str => {                                  // make text safe for the chosen font
      str = String(str ?? '');
      if (unicode) return str;
      return str.replace(/₹/g, 'Rs. ').replace(/−/g, '-').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x00-\xFF]/g, '');
    };
    const font = (style, size, color) => { doc.setFont(F, style); doc.setFontSize(size); doc.setTextColor(...(color || BODY)); };
    const lh = size => size * 0.3528 * 1.4;            // line height in mm for a font size in pt
    const wrap = (text, width) => doc.splitTextToSize(T(text), width);

    const accent = hexToRgb(s.color);
    // brand palette (from the logo): navy for title & total, royal for table & accents, azure for labels
    const bc = s.brandColors || {};
    const NAVY = bc.navy ? hexToRgb(bc.navy) : accent, ROYAL = bc.royal ? hexToRgb(bc.royal) : accent;
    const AZURE = bc.azure ? hexToRgb(bc.azure) : accent, SKY = bc.sky ? hexToRgb(bc.sky) : accent;
    const c = calc(q);
    const showTax = q.taxmode !== 'none';
    const hasDisc = q.items.some(it => parseFloat(it.disc) > 0);
    const hasHsn = q.items.some(it => String(it.hsn || '').trim());
    const n = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; };
    const inv = q.type === 'invoice';
    const paid = inv ? n(q.paid) : 0, balance = c.total - paid;
    const TITLE = inv ? (q.taxmode === 'intra' || q.taxmode === 'inter' ? 'TAX INVOICE' : 'INVOICE') : 'QUOTATION';

    let y = M;
    const imgType = src => /^data:image\/png/i.test(src) ? 'PNG' : 'JPEG';
    const okImg = src => /^data:image\/(png|jpe?g)/i.test(src || '');

    /* ---------------- Watermark (faint logo behind each page) ---------------- */
    const marked = new Set();
    let wm = null;
    if (s.watermark !== false && okImg(s.logo)) {
      const faded = okImg(s.wmImg) ? s.wmImg : null;     // pre-faded on white: no transparency needed in the viewer
      try { const p = doc.getImageProperties(faded || s.logo); wm = { r: p.width / p.height, img: faded }; } catch (e) { wm = null; }
    }
    const watermark = () => {
      const pg = doc.internal.getCurrentPageInfo().pageNumber;
      if (!wm || marked.has(pg)) return;
      marked.add(pg);
      let w = 120, h = w / wm.r;
      if (h > 120) { h = 120; w = h * wm.r; }
      const x = (PAGE_W - w) / 2, wy = (PAGE_H - h) / 2 + 8;
      if (wm.img) { doc.addImage(wm.img, imgType(wm.img), x, wy, w, h, 'wm', 'SLOW'); return; }
      try {
        doc.setGState(new doc.GState({ opacity: 0.09 }));
        doc.addImage(s.logo, imgType(s.logo), x, wy, w, h, 'logo', 'SLOW');
      } finally { doc.setGState(new doc.GState({ opacity: 1 })); }
    };
    watermark();
    const ensure = h => { if (y + h > BOTTOM) { doc.addPage(); y = M; watermark(); } };

    /* ---------------- Header ---------------- */
    // colour strip: the logo's blues, navy → royal → azure → sky
    const stops = [[0, NAVY], [0.4, ROYAL], [0.7, AZURE], [1, SKY]], STEPS = 84;
    for (let i = 0; i < STEPS; i++) {
      const t = i / (STEPS - 1);
      let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      const [t0, c0] = stops[k], [t1, c1] = stops[k + 1], f = (t - t0) / (t1 - t0 || 1);
      doc.setFillColor(...c0.map((v, j) => Math.round(v + (c1[j] - v) * f)));
      doc.rect(i * PAGE_W / STEPS, 0, PAGE_W / STEPS + 0.3, 3.6, 'F');
    }
    y = 13;

    // right block: title + meta (fixed width so the left block knows its room)
    const RIGHT_W = 62, rx = PAGE_W - M;
    let ry = y;
    font('bold', TITLE.length > 9 ? 18 : 20, NAVY);
    doc.text(TITLE, rx, ry + 6.5, { align: 'right', charSpace: TITLE.length > 9 ? 0.6 : 1 });
    ry += 12;
    const meta = [[inv ? 'Invoice No.' : 'Quote No.', q.no], [inv ? 'Invoice Date' : 'Date', fmtDate(q.date)]];
    if (q.valid) meta.push([inv ? 'Due Date' : 'Valid Until', fmtDate(q.valid)]);
    if (inv && String(q.ref || '').trim()) meta.push(['Ref / PO No.', q.ref]);
    if (inv && String(q.pos || '').trim()) meta.push(['Place of Supply', q.pos]);
    // values right-aligned; labels in one column to their left (values wrap if very long)
    font('bold', 8.8, DARK);
    const VAL_MAX = 36;
    const valW = Math.min(VAL_MAX, Math.max(...meta.map(([, v]) => doc.getTextWidth(T(v)))));
    const labelX = rx - Math.max(26, valW + 4);
    meta.forEach(([k, v]) => {
      font('bold', 8.8, DARK);
      const vl = doc.splitTextToSize(T(v), VAL_MAX);
      doc.text(vl, rx, ry, { align: 'right' });
      font('normal', 8.8, GRAY); doc.text(T(k), labelX, ry, { align: 'right' });
      ry += vl.length * lh(8.8) + 0.8;
    });

    // left block: logo | divider | name + details, vertically centred together
    const leftW = PAGE_W - 2 * M - RIGHT_W - 6;
    let logo = null;
    if (okImg(s.logo)) {
      try {
        const p = doc.getImageProperties(s.logo), r = p.width / p.height;
        // same visual weight for any shape: keep the area constant, then clamp
        let w = Math.sqrt(820 * r), h = Math.sqrt(820 / r);
        if (h > 28) { h = 28; w = h * r; }
        if (w > 52) { w = 52; h = w / r; }
        logo = { w, h };
      } catch (e) { logo = null; }
    }
    const tx = logo ? M + logo.w + 9 : M;
    const textW = leftW - (tx - M);
    font('bold', 15, DARK);
    const nameLines = wrap(s.name || 'Your Business Name', textW);
    font('normal', 8.6, [75, 85, 99]);
    const companyInfo = [s.address, [s.phone, s.email].filter(Boolean).join('  ·  '), s.web, s.gstin ? 'GSTIN: ' + s.gstin : ''].filter(Boolean).join('\n');
    const infoLines = companyInfo ? wrap(companyInfo, textW) : [];
    const textH = nameLines.length * lh(15) + (infoLines.length ? 1.2 + infoLines.length * lh(8.6) : 0);
    const blockH = Math.max(logo ? logo.h : 0, textH);
    if (logo) {
      doc.addImage(s.logo, imgType(s.logo), M, y + (blockH - logo.h) / 2, logo.w, logo.h, 'logo', 'SLOW');
      doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
      doc.line(M + logo.w + 4.5, y + 1, M + logo.w + 4.5, y + blockH - 1);
    }
    let hy = y + (blockH - textH) / 2;
    font('bold', 15, DARK);
    doc.text(nameLines, tx, hy + lh(15) * 0.75);
    hy += nameLines.length * lh(15) + 1.2;
    if (infoLines.length) { font('normal', 8.6, [75, 85, 99]); doc.text(infoLines, tx, hy + lh(8.6) * 0.75); }

    y = Math.max(y + blockH, ry - 2) + 6;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.35); doc.line(M, y, PAGE_W - M, y);
    y += 6;

    /* ---------------- Client / Subject panel ---------------- */
    const cl = q.client;
    const pad = 4.5, colW = q.subject ? 100 : PAGE_W - 2 * M - 2 * pad;
    font('bold', 11.5, DARK);
    const cname = wrap(cl.name || cl.company || '—', colW);
    font('normal', 8.8, [75, 85, 99]);
    const clientInfo = [cl.company && cl.name ? cl.company : '', cl.address, [cl.phone, cl.email].filter(Boolean).join('  ·  '), cl.gstin ? 'GSTIN: ' + cl.gstin : ''].filter(Boolean).join('\n');
    const cLines = clientInfo ? wrap(clientInfo, colW) : [];
    font('bold', 9.5, DARK);
    const subjW = PAGE_W - 2 * M - 2 * pad - colW - 10;
    const sLines = q.subject ? wrap(q.subject, subjW) : [];
    const leftPanelH = 4.5 + cname.length * lh(11.5) + cLines.length * lh(8.8);
    const rightPanelH = sLines.length ? 4.5 + sLines.length * lh(9.5) : 0;
    const panelH = Math.max(leftPanelH, rightPanelH) + 2 * pad - 1;
    doc.setFillColor(248, 250, 252); doc.setDrawColor(...LINE); doc.setLineWidth(0.25);
    doc.roundedRect(M, y, PAGE_W - 2 * M, panelH, 2, 2, 'FD');
    doc.setFillColor(...ROYAL); doc.rect(M, y + 2, 1.2, panelH - 4, 'F');
    let cy = y + pad + 2.6;
    font('bold', 7.6, AZURE); doc.text(inv ? 'BILL TO' : 'QUOTATION FOR', M + pad + 1, cy, { charSpace: 0.4 });
    cy += 4.6;
    font('bold', 11.5, DARK); doc.text(cname, M + pad + 1, cy); cy += cname.length * lh(11.5) - 0.6;
    if (cLines.length) { font('normal', 8.8, [75, 85, 99]); doc.text(cLines, M + pad + 1, cy); }
    if (sLines.length) {
      const sx = PAGE_W - M - pad;
      let sy = y + pad + 2.6;
      font('bold', 7.6, AZURE); doc.text('SUBJECT', sx, sy, { align: 'right', charSpace: 0.4 });
      sy += 4.6;
      font('bold', 9.5, DARK); doc.text(sLines, sx, sy, { align: 'right' });
    }
    y += panelH + 6;

    /* ---------------- Items table ---------------- */
    const head = ['#', 'Description'];
    if (hasHsn) head.push('HSN/SAC');
    head.push('Qty', 'Rate');
    if (hasDisc) head.push('Disc');
    if (showTax) head.push('Tax');
    head.push('Amount');

    const body = q.items.map((it, i) => {
      const row = [String(i + 1), T(it.desc || '—')];
      if (hasHsn) row.push(T(it.hsn || ''));
      row.push(T(`${n(it.qty)} ${it.unit || ''}`.trim()), T(money(n(it.rate))));
      if (hasDisc) row.push(n(it.disc) ? n(it.disc) + '%' : '-');
      if (showTax) row.push(n(it.tax) + '%');
      row.push(T(money(c.lines[i].net)));
      return row;
    });

    const columnStyles = { 0: { halign: 'center', cellWidth: 9 } };
    head.forEach((h, i) => {
      if (['Qty', 'Rate', 'Disc', 'Tax', 'Amount'].includes(h)) columnStyles[i] = { halign: 'right', cellWidth: 'wrap' };
      if (h === 'HSN/SAC') columnStyles[i] = { halign: 'center', cellWidth: 'wrap' };
      if (h === 'Description') columnStyles[i] = { cellWidth: 'auto' };
    });
    const headStyles = {};
    head.forEach((h, i) => { headStyles[i] = columnStyles[i]?.halign; });

    doc.autoTable({
      startY: y,
      head: [head],
      body,
      theme: 'plain',
      margin: { left: M, right: M, top: M, bottom: PAGE_H - BOTTOM },
      styles: { font: F, fontSize: 9, textColor: BODY, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 }, lineColor: LINE, valign: 'top', overflow: 'linebreak' },
      headStyles: { fillColor: ROYAL, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.8 },
      alternateRowStyles: wm ? {} : { fillColor: [249, 250, 251] },
      bodyStyles: { lineWidth: { bottom: 0.2 } },
      columnStyles,
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      willDrawPage: () => watermark(),
      didParseCell: d => { if (d.section === 'head' && headStyles[d.column.index]) d.cell.styles.halign = headStyles[d.column.index]; },
    });
    y = doc.lastAutoTable.finalY + 6;

    /* ---------------- Totals + amount in words ---------------- */
    const totals = [['Subtotal', money(c.subtotal)]];
    if (c.disc) totals.push([`Discount${q.disctype === 'pct' ? ' (' + n(q.disc) + '%)' : ''}`, '− ' + money(c.disc)]);
    Object.entries(c.taxByRate).sort((a, b) => a[0] - b[0]).forEach(([rate, amt]) => {
      if (q.taxmode === 'intra') { totals.push([`CGST @ ${rate / 2}%`, money(amt / 2)], [`SGST @ ${rate / 2}%`, money(amt / 2)]); }
      else if (q.taxmode === 'inter') totals.push([`IGST @ ${rate}%`, money(amt)]);
      else totals.push([`Tax @ ${rate}%`, money(amt)]);
    });
    if (c.ship) totals.push(['Shipping / Other', money(c.ship)]);
    if (Math.abs(c.roundOff) >= 0.005) totals.push(['Round Off', (c.roundOff > 0 ? '+ ' : '− ') + money(Math.abs(c.roundOff))]);

    const totW = 78, totX = PAGE_W - M - totW, rowH = lh(9.2) + 0.8;
    const wordsW = totX - M - 8;
    font('bold', 9.5, DARK);
    const words = wrap(inWords(c.total), wordsW);
    const bankLines = s.bank ? (font('normal', 8.8), wrap(s.bank, wordsW)) : [];
    const leftH = 5 + words.length * lh(9.5) + (bankLines.length ? 7 + bankLines.length * lh(8.8) : 0);
    const rightH = totals.length * rowH + 10 + (paid > 0 ? 2 * rowH + 4 : 0);
    ensure(Math.max(leftH, rightH));

    // left: words + bank
    let wy = y + 3;
    font('bold', 7.8, ROYAL); doc.text('AMOUNT IN WORDS', M, wy, { charSpace: 0.3 }); wy += 4.6;
    font('bold', 9.5, DARK); doc.text(words, M, wy); wy += words.length * lh(9.5);
    if (bankLines.length) {
      wy += 4;
      font('bold', 7.8, ROYAL); doc.text('BANK DETAILS', M, wy, { charSpace: 0.3 }); wy += 4.4;
      font('normal', 8.8, BODY); doc.text(bankLines, M, wy); wy += bankLines.length * lh(8.8);
    }

    // right: totals
    let ty = y + 3;
    totals.forEach(([k, v]) => {
      font('normal', 9.2, [55, 65, 81]); doc.text(T(k), totX + 2, ty);
      doc.text(T(v), PAGE_W - M - 2, ty, { align: 'right' });
      ty += rowH;
    });
    ty += 0.5;
    doc.setFillColor(...NAVY); doc.rect(totX, ty - 4.6, totW, 9, 'F');
    font('bold', 11.5, [255, 255, 255]);
    doc.text('Total', totX + 2.5, ty + 1.4);
    doc.text(T(money(c.total)), PAGE_W - M - 2.5, ty + 1.4, { align: 'right' });
    ty += 8;
    if (paid > 0) {
      ty += 1.5;
      font('normal', 9.2, [55, 65, 81]); doc.text('Amount Received', totX + 2, ty);
      doc.text(T('− ' + money(paid)), PAGE_W - M - 2, ty, { align: 'right' });
      ty += rowH + 0.5;
      font('bold', 10.5, NAVY); doc.text('Balance Due', totX + 2, ty);
      doc.text(T(money(balance)), PAGE_W - M - 2, ty, { align: 'right' });
      doc.setDrawColor(...ROYAL); doc.setLineWidth(0.5); doc.line(totX, ty + 2, PAGE_W - M, ty + 2);
      ty += 5;
    }

    y = Math.max(wy, ty) + 4;

    /* ---------------- Notes & Terms ---------------- */
    const section = (title, text) => {
      if (!String(text || '').trim()) return;
      font('normal', 8.8, BODY);
      const lines = wrap(text, PAGE_W - 2 * M);
      ensure(10 + Math.min(lines.length, 3) * lh(8.8));   // keep heading with first lines
      font('bold', 7.8, ROYAL); doc.text(title, M, y, { charSpace: 0.3 }); y += 4.6;
      font('normal', 8.8, BODY);
      lines.forEach(line => { ensure(lh(8.8)); doc.text(line, M, y); y += lh(8.8); });
      y += 4;
    };
    section('NOTES', q.notes);
    section('TERMS & CONDITIONS', q.terms);

    /* ---------------- Signature ---------------- */
    const sigW = 62, sigX = PAGE_W - M - sigW;
    let sigImgH = 0, sigImg = null;
    if (s.sign && /^data:image\/(png|jpe?g)/i.test(s.sign)) {
      try { const p = doc.getImageProperties(s.sign); sigImgH = 16; let w = sigImgH * p.width / p.height; if (w > sigW) { w = sigW; sigImgH = w * p.height / p.width; } sigImg = { w }; } catch (e) { sigImg = null; sigImgH = 0; }
    }
    const sigBlockH = Math.max(sigImgH, 14) + 12;
    ensure(sigBlockH + 4);
    y += 4;
    if (sigImg) doc.addImage(s.sign, /png/i.test(s.sign.slice(0, 20)) ? 'PNG' : 'JPEG', sigX + (sigW - sigImg.w) / 2, y, sigImg.w, sigImgH);
    y += Math.max(sigImgH, 14) + 2;
    doc.setDrawColor(156, 163, 175); doc.setLineWidth(0.3); doc.line(sigX, y, sigX + sigW, y);
    y += 4.5;
    font('normal', 8.8, BODY);
    const forLine = wrap('For ' + (s.name || 'Your Business'), sigW);
    doc.text(forLine, sigX + sigW / 2, y, { align: 'center' }); y += forLine.length * lh(8.8);
    font('normal', 8.4, GRAY); doc.text('Authorised Signatory', sigX + sigW / 2, y, { align: 'center' });

    /* ---------------- Footer on every page ---------------- */
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      doc.setDrawColor(...LINE); doc.setLineWidth(0.2); doc.line(M, PAGE_H - 11, PAGE_W - M, PAGE_H - 11);
      font('normal', 7.5, [156, 163, 175]);
      doc.text(`This is a computer-generated ${inv ? 'invoice' : 'quotation'}.`, M, PAGE_H - 7);
      doc.text(T(`${q.no}  ·  Page ${p} of ${pages}`), PAGE_W - M, PAGE_H - 7, { align: 'right' });
    }
    return doc;
  }

  root.QuotePDF = { build, arrayBufferToBase64 };
})(typeof window !== 'undefined' ? window : globalThis);
