import { CUSTOM_PRODUCT_IMAGE } from "@/lib/savedRoutineItem";
import {
  usesRoutineCardPeriods,
  type RoutineCardData,
  type RoutineCardLayout,
  type RoutineCardPalette,
  type RoutineCardProduct,
} from "@/lib/routineCardData";

const WIDTH = 640;
const INSET = 30;
const CONTENT_WIDTH = WIDTH - 2 * INSET;
const MONO = '"Courier New", Courier, monospace';

const palettes = {
  normal: { paper: "#f9fcfb", ink: "#172735", bar: "#0e4b84", muted: "#4c606f", line: "#9eaeba", border: "#c9d3db" },
  ink: { paper: "#faf3e7", ink: "#292720", bar: "#2b3237", muted: "#5e5245", line: "#afa18e", border: "#cfc3b2" },
};

function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    if (crossOrigin) image.crossOrigin = "anonymous";
    function finish(result: HTMLImageElement | null) {
      clearTimeout(timeout);
      image.onload = image.onerror = null;
      if (!result) image.removeAttribute("src");
      resolve(result);
    }
    const timeout = window.setTimeout(() => finish(null), 4000);
    image.onload = () => finish(image);
    image.onerror = () => finish(null);
    image.src = src;
  });
}

async function loadThumbnail(source: string | null) {
  if (!source) return null;
  if (source.startsWith("/") && !source.startsWith("//")) return loadImage(source);
  try {
    const url = new URL(source);
    if (url.protocol !== "https:") return null;
    const direct = await loadImage(url.href, true);
    if (direct) return direct;
    // Next.js checks this URL against the app's configured image hosts and paths.
    return loadImage(`/_next/image?url=${encodeURIComponent(url.href)}&w=128&q=75`);
  } catch {
    return null;
  }
}

export async function prepareRoutineCardImages(products: RoutineCardProduct[]) {
  const sources = [...new Set(products.map(({ image }) => image).filter((src): src is string => !!src))];
  const entries = await Promise.all(sources.map(async (source) => [source, await loadThumbnail(source)] as const));
  return {
    thumbnails: new Map(entries),
    logo: sources.includes(CUSTOM_PRODUCT_IMAGE)
      ? new Map(entries).get(CUSTOM_PRODUCT_IMAGE) ?? null
      : await loadImage(CUSTOM_PRODUCT_IMAGE),
  };
}

type CardImages = Awaited<ReturnType<typeof prepareRoutineCardImages>>;

function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    if (ctx.measureText(word).width <= width) {
      line = word;
      continue;
    }
    for (const character of word) {
      if (line && ctx.measureText(line + character).width > width) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function contain(ctx: CanvasRenderingContext2D, image: HTMLImageElement | null, x: number, y: number, size: number) {
  if (!image || !image.naturalWidth || !image.naturalHeight) return;
  const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  ctx.drawImage(image, x + (size - width) / 2, y + (size - height) / 2, width, height);
}

function priceLabel(price: number | null) {
  return price === null ? "-" : `$${price.toFixed(2)}`;
}

export async function renderRoutineCard(
  data: RoutineCardData,
  palette: RoutineCardPalette,
  layout: RoutineCardLayout,
  images: CardImages,
): Promise<Blob> {
  const font = getComputedStyle(document.documentElement).getPropertyValue("--font-red-hat-display").trim() || "Arial";
  await Promise.allSettled([
    document.fonts.load(`700 46px ${font}`, data.title),
    document.fonts.load(`600 17px ${font}`, data.products.map(({ name }) => name).join(" ")),
  ]);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't prepare this image.");
  const colors = palettes[palette];
  const showPrices = layout !== "inventory";
  const grouped = usesRoutineCardPeriods(data, layout);
  const productCount = grouped ? data.assignedCount : data.products.length;
  const totalPrice = grouped ? data.assignedTotal : data.total;
  const dense = productCount > 10;
  const balanced = productCount > 5;

  // Use the same measured layout for the preview and download, at the full card height.
  function draw(ctx: CanvasRenderingContext2D, paint: boolean) {
    ctx.textBaseline = "top";

    function text(value: string, x: number, y: number, style: string, color = colors.ink, align: CanvasTextAlign = "left") {
      if (!paint) return;
      ctx.font = style;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(value, x, y);
    }

    function rule(x1: number, y1: number, x2: number, y2: number, dashed = false, color = colors.line) {
      if (!paint) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash(dashed ? [2, 3] : []);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    function section(products: RoutineCardProduct[], x: number, y: number, width: number, label?: string, narrow = false) {
      rule(x, y + 0.5, x + width, y + 0.5, true);
      y += 8;
      if (label) {
        const period = label === "AM" || label === "PM";
        if (paint && period) {
          ctx.fillStyle = colors.bar;
          ctx.beginPath();
          ctx.arc(x + 2, y + 12, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        text(label, x + (period ? 11 : 0), y + 2, `700 19px ${MONO}`);
        if (period) text(`${products.length} ${products.length === 1 ? "step" : "steps"}`, x + width, y + 5, `13px ${MONO}`, colors.muted, "right");
        y += 25;
      }

      const photo = narrow ? (dense ? 40 : balanced ? 46 : 52) : dense ? 44 : balanced ? 60 : 76;
      const padding = narrow ? (dense ? 6 : 8) : dense ? 4 : balanced ? 8 : 12;
      const imageX = x + (narrow ? 26 : 35);
      const nameX = imageX + photo + (narrow ? 6 : 9);
      const right = x + width;
      const fontSize = narrow ? 14 : 17;
      const nameFont = `600 ${fontSize}px ${font}`;
      const lineHeight = fontSize + 3;
      const priceFont = `700 16px ${MONO}`;

      for (const [index, product] of products.entries()) {
        const amount = priceLabel(product.price);
        ctx.font = priceFont;
        const priceWidth = showPrices ? ctx.measureText(amount).width : 0;
        const nameWidth = Math.min(right - nameX - (showPrices && !narrow ? Math.max(76, priceWidth + 15) : 0),
          showPrices && !narrow ? (dense ? 312 : 340) : Infinity);
        ctx.font = nameFont;
        const names = wrapText(ctx, product.name, nameWidth);
        ctx.font = "13px Arial";
        const brandWidth = narrow ? nameWidth - priceWidth - 7 : nameWidth;
        const brands = product.brand ? wrapText(ctx, product.brand, brandWidth) : [];
        const metaHeight = narrow || brands.length ? Math.max(1, brands.length) * 15 + 4 : 0;
        const copyHeight = metaHeight + names.length * lineHeight;
        const bodyHeight = Math.max(photo, copyHeight);
        const rowY = y + padding;
        const imageY = rowY + (bodyHeight - photo) / 2;
        const copyY = rowY + (bodyHeight - copyHeight) / 2;

        if (paint) {
          const image = (product.image ? images.thumbnails.get(product.image) : null) ?? images.logo;
          ctx.fillStyle = "#fff";
          ctx.strokeStyle = colors.border;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.roundRect(imageX + 0.5, imageY + 0.5, photo - 1, photo - 1, 4);
          ctx.fill();
          ctx.stroke();
          contain(ctx, image, imageX + 5, imageY + 5, photo - 10);
        }

        text(String(index + 1).padStart(2, "0"), x, rowY + (bodyHeight - 15) / 2, `700 15px ${MONO}`, colors.muted);
        brands.forEach((brand, line) => text(brand, nameX, copyY + line * 15, "13px Arial", colors.muted));
        names.forEach((name, line) => text(name, nameX, copyY + metaHeight + line * lineHeight, nameFont));

        if (showPrices) {
          const priceY = narrow ? copyY : rowY + (bodyHeight - 16) / 2;
          ctx.font = "13px Arial";
          const leaderStart = narrow ? nameX + ctx.measureText(brands[0] ?? "").width + 5 : nameX + nameWidth + 9;
          if (leaderStart < right - priceWidth - 8) rule(leaderStart, priceY + 11.5, right - priceWidth - 8, priceY + 11.5, true);
          text(amount, right, priceY, priceFont, colors.ink, "right");
        }
        y += bodyHeight + 2 * padding;
      }
      return y + 8;
    }

    if (paint) {
      ctx.fillStyle = colors.paper;
      ctx.fillRect(0, 0, WIDTH, canvas.height);
      ctx.fillStyle = colors.bar;
      ctx.fillRect(0, 0, WIDTH, 6);
    }

    ctx.font = `700 46px ${font}`;
    const title = wrapText(ctx, data.title, CONTENT_WIDTH);
    title.forEach((line, index) => text(line, INSET, 33 + index * 48, `700 46px ${font}`));
    let y = 37 + title.length * 48;
    const metadataFont = `14px ${MONO}`;
    const metadataValueFont = `700 ${metadataFont}`;
    const skinTypePrefix = "Skin type ";
    ctx.font = metadataFont;
    const skinTypePrefixWidth = ctx.measureText(skinTypePrefix).width;
    ctx.font = metadataValueFont;
    const metaLines = data.skinTypes.length
      ? wrapText(ctx, skinTypePrefix + data.skinTypes.join(" / "), CONTENT_WIDTH)
      : [];
    const author = data.author?.trim();
    if (author) {
      const handle = `@${author}`;
      const last = metaLines.at(-1);
      const combined = `${last}  |  ${handle}`;
      if (last && ctx.measureText(combined).width <= CONTENT_WIDTH) {
        metaLines[metaLines.length - 1] = combined;
      } else {
        metaLines.push(...wrapText(ctx, handle, CONTENT_WIDTH));
      }
    }
    metaLines.forEach((line, index) => {
      const lineY = y + index * 19;
      if (index === 0 && data.skinTypes.length) {
        text(skinTypePrefix, INSET, lineY, metadataFont, colors.muted);
        text(line.slice(skinTypePrefix.length), INSET + skinTypePrefixWidth, lineY, metadataValueFont);
      } else {
        text(line, INSET, lineY, metadataValueFont);
      }
    });
    y += metaLines.length * 19 + 17;

    if (grouped) {
      if (layout === "compact" && data.am.length && data.pm.length) {
        const half = CONTENT_WIDTH / 2;
        const amEnd = section(data.am, INSET, y, half - 12, "AM", true);
        const pmEnd = section(data.pm, INSET + half + 12, y, half - 12, "PM", true);
        rule(INSET + half + 0.5, y, INSET + half + 0.5, Math.max(amEnd, pmEnd), false, colors.border);
        y = Math.max(amEnd, pmEnd);
      } else {
        if (data.am.length) y = section(data.am, INSET, y, CONTENT_WIDTH, "AM");
        if (data.pm.length) y = section(data.pm, INSET, y, CONTENT_WIDTH, "PM");
      }
    } else {
      y = section(data.products, INSET, y, CONTENT_WIDTH);
    }

    if (showPrices) {
      if (paint) {
        ctx.fillStyle = colors.bar;
        ctx.fillRect(INSET, y, CONTENT_WIDTH, 57);
      }
      text("PRICED TOTAL", INSET + 16, y + 19, `700 16px ${MONO}`, "#fff");
      const total = totalPrice === null ? "-" : `${data.currency} ${priceLabel(totalPrice)}`;
      text(total, WIDTH - INSET - 16, y + 15, `700 24px ${MONO}`, "#fff", "right");
      y += 67;
    }
    rule(INSET, y + 0.5, WIDTH - INSET, y + 0.5, showPrices, colors.border);
    if (paint) contain(ctx, images.logo, INSET, y + 9, 26);
    text("clearup.skin", INSET + 30, y + 14, `700 13px ${MONO}`);
    if (showPrices) text(`ROUTINE SPEC // ${data.currency}`, WIDTH - INSET, y + 14, `12px ${MONO}`, colors.muted, "right");
    const bottom = y + 53;
    if (paint) {
      ctx.fillStyle = colors.bar;
      ctx.globalAlpha = 0.1;
      ctx.beginPath();
      ctx.moveTo(0, bottom - 6);
      ctx.bezierCurveTo(140, bottom - 15, 244, bottom, 413, bottom - 6);
      ctx.bezierCurveTo(490, bottom - 8, 555, bottom - 13, WIDTH, bottom - 7);
      ctx.lineTo(WIDTH, bottom);
      ctx.lineTo(0, bottom);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    return bottom;
  }

  const height = Math.ceil(draw(ctx, false));
  // Keep the longest receipts inside conservative mobile canvas dimensions.
  const scale = Math.min(2, 4096 / height);
  canvas.width = Math.ceil(WIDTH * scale);
  canvas.height = Math.ceil(height * scale);
  ctx.scale(scale, scale);
  draw(ctx, true);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      if (blob) resolve(blob);
      else reject(new Error("Couldn't prepare this image."));
    }, "image/png");
  });
}
