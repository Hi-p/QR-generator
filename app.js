const TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const ECC_CODEWORDS_PER_BLOCK = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
};
const EC_BLOCKS = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
};
const ALIGNMENT_POSITIONS = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];
const FORMAT_ECL_BITS = { L: 1, M: 0, Q: 3, H: 2 };
const DEFAULT_TEXT = "https://example.com";
const THEME_KEY = "qr-generator-theme";

function createQr(text, errorLevel = "Q") {
  const bytes = Array.from(new TextEncoder().encode(text));
  const version = chooseVersion(bytes.length, errorLevel);
  const dataCodewords = getDataCodewords(version, errorLevel);
  const data = encodeData(bytes, version, dataCodewords);
  const codewords = addErrorCorrectionAndInterleave(data, version, errorLevel);
  const matrix = buildMatrix(codewords, version, errorLevel);
  return { matrix, size: matrix.length, version, errorLevel, byteLength: bytes.length };
}

function chooseVersion(byteLength, errorLevel) {
  for (let version = 1; version <= 10; version += 1) {
    const countBits = version < 10 ? 8 : 16;
    const neededBits = 4 + countBits + byteLength * 8;
    if (neededBits <= getDataCodewords(version, errorLevel) * 8) {
      return version;
    }
  }
  throw new Error("현재 생성기는 버전 10까지 지원합니다. 내용을 조금 줄이거나 오류 보정을 낮춰주세요.");
}

function getDataCodewords(version, errorLevel) {
  return TOTAL_CODEWORDS[version] - ECC_CODEWORDS_PER_BLOCK[errorLevel][version] * EC_BLOCKS[errorLevel][version];
}

function encodeData(bytes, version, dataCodewords) {
  const bits = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => appendBits(bits, byte, 8));

  const capacity = dataCodewords * 8;
  appendBits(bits, 0, Math.min(4, capacity - bits.length));
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  }

  for (let pad = 0; data.length < dataCodewords; pad += 1) {
    data.push(pad % 2 === 0 ? 0xec : 0x11);
  }
  return data;
}

function appendBits(bits, value, length) {
  for (let i = length - 1; i >= 0; i -= 1) {
    bits.push((value >>> i) & 1);
  }
}

function addErrorCorrectionAndInterleave(data, version, errorLevel) {
  const numBlocks = EC_BLOCKS[errorLevel][version];
  const eccLen = ECC_CODEWORDS_PER_BLOCK[errorLevel][version];
  const totalCodewords = TOTAL_CODEWORDS[version];
  const numShortBlocks = numBlocks - (totalCodewords % numBlocks);
  const shortBlockLen = Math.floor(totalCodewords / numBlocks);
  const blocks = [];
  let offset = 0;

  for (let i = 0; i < numBlocks; i += 1) {
    const dataLen = shortBlockLen - eccLen + (i < numShortBlocks ? 0 : 1);
    const dataBlock = data.slice(offset, offset + dataLen);
    offset += dataLen;
    blocks.push({
      data: dataBlock,
      ecc: reedSolomonRemainder(dataBlock, eccLen),
    });
  }

  const result = [];
  const maxDataLen = Math.max(...blocks.map((block) => block.data.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    blocks.forEach((block) => {
      if (i < block.data.length) {
        result.push(block.data[i]);
      }
    });
  }
  for (let i = 0; i < eccLen; i += 1) {
    blocks.forEach((block) => result.push(block.ecc[i]));
  }
  return result;
}

function reedSolomonRemainder(data, degree) {
  const generator = reedSolomonGenerator(degree);
  const result = new Array(degree).fill(0);

  data.forEach((byte) => {
    const factor = byte ^ result.shift();
    result.push(0);
    generator.slice(1).forEach((coefficient, index) => {
      result[index] ^= gfMultiply(coefficient, factor);
    });
  });

  return result;
}

function reedSolomonGenerator(degree) {
  let result = [1];
  for (let i = 0; i < degree; i += 1) {
    result = polynomialMultiply(result, [1, gfPow(2, i)]);
  }
  return result;
}

function polynomialMultiply(left, right) {
  const result = new Array(left.length + right.length - 1).fill(0);
  left.forEach((leftValue, i) => {
    right.forEach((rightValue, j) => {
      result[i + j] ^= gfMultiply(leftValue, rightValue);
    });
  });
  return result;
}

function gfPow(value, exponent) {
  let result = 1;
  for (let i = 0; i < exponent; i += 1) {
    result = gfMultiply(result, value);
  }
  return result;
}

function gfMultiply(left, right) {
  let result = 0;
  let a = left;
  let b = right;
  while (b > 0) {
    if ((b & 1) !== 0) {
      result ^= a;
    }
    a <<= 1;
    if ((a & 0x100) !== 0) {
      a ^= 0x11d;
    }
    b >>>= 1;
  }
  return result;
}

function buildMatrix(codewords, version, errorLevel) {
  const size = version * 4 + 17;
  const base = createEmptyMatrix(size);
  drawFunctionPatterns(base, version);

  const dataBits = codewords.flatMap((codeword) => {
    const bits = [];
    appendBits(bits, codeword, 8);
    return bits;
  });

  let bestMatrix = null;
  let bestPenalty = Infinity;
  let bestMask = 0;

  for (let mask = 0; mask < 8; mask += 1) {
    const test = cloneMatrix(base);
    drawCodewords(test, dataBits, mask);
    drawFormatBits(test, errorLevel, mask);
    const penalty = getPenalty(test.modules);
    if (penalty < bestPenalty) {
      bestMatrix = test.modules;
      bestPenalty = penalty;
      bestMask = mask;
    }
  }

  const finalMatrix = {
    modules: bestMatrix,
    isFunction: cloneMatrix(base).isFunction,
  };
  drawFormatBits(finalMatrix, errorLevel, bestMask);
  return finalMatrix.modules;
}

function createEmptyMatrix(size) {
  return {
    modules: Array.from({ length: size }, () => new Array(size).fill(false)),
    isFunction: Array.from({ length: size }, () => new Array(size).fill(false)),
  };
}

function cloneMatrix(source) {
  return {
    modules: source.modules.map((row) => row.slice()),
    isFunction: source.isFunction.map((row) => row.slice()),
  };
}

function drawFunctionPatterns(matrix, version) {
  const size = matrix.modules.length;
  drawFinderPattern(matrix, 3, 3);
  drawFinderPattern(matrix, size - 4, 3);
  drawFinderPattern(matrix, 3, size - 4);

  for (let i = 0; i < size; i += 1) {
    if (!matrix.isFunction[6][i]) {
      setFunctionModule(matrix, i, 6, i % 2 === 0);
    }
    if (!matrix.isFunction[i][6]) {
      setFunctionModule(matrix, 6, i, i % 2 === 0);
    }
  }

  ALIGNMENT_POSITIONS[version].forEach((x) => {
    ALIGNMENT_POSITIONS[version].forEach((y) => {
      const overlapsFinder =
        (x === 6 && y === 6) || (x === 6 && y === size - 7) || (x === size - 7 && y === 6);
      if (!overlapsFinder) {
        drawAlignmentPattern(matrix, x, y);
      }
    });
  });

  drawFormatBits(matrix, "L", 0);
  if (version >= 7) {
    drawVersionBits(matrix, version);
  }
  setFunctionModule(matrix, 8, size - 8, true);
}

function drawFinderPattern(matrix, centerX, centerY) {
  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const x = centerX + dx;
      const y = centerY + dy;
      if (x < 0 || y < 0 || x >= matrix.modules.length || y >= matrix.modules.length) {
        continue;
      }
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      setFunctionModule(matrix, x, y, distance !== 2 && distance !== 4);
    }
  }
}

function drawAlignmentPattern(matrix, centerX, centerY) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      setFunctionModule(matrix, centerX + dx, centerY + dy, distance !== 1);
    }
  }
}

function drawFormatBits(matrix, errorLevel, mask) {
  const size = matrix.modules.length;
  const bits = getFormatBits(errorLevel, mask);

  for (let i = 0; i <= 5; i += 1) {
    setFunctionModule(matrix, 8, i, getBit(bits, i));
  }
  setFunctionModule(matrix, 8, 7, getBit(bits, 6));
  setFunctionModule(matrix, 8, 8, getBit(bits, 7));
  setFunctionModule(matrix, 7, 8, getBit(bits, 8));
  for (let i = 9; i < 15; i += 1) {
    setFunctionModule(matrix, 14 - i, 8, getBit(bits, i));
  }

  for (let i = 0; i < 8; i += 1) {
    setFunctionModule(matrix, size - 1 - i, 8, getBit(bits, i));
  }
  for (let i = 8; i < 15; i += 1) {
    setFunctionModule(matrix, 8, size - 15 + i, getBit(bits, i));
  }
  setFunctionModule(matrix, 8, size - 8, true);
}

function getFormatBits(errorLevel, mask) {
  const data = (FORMAT_ECL_BITS[errorLevel] << 3) | mask;
  let bits = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if (((bits >>> i) & 1) !== 0) {
      bits ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | bits) ^ 0x5412;
}

function drawVersionBits(matrix, version) {
  const size = matrix.modules.length;
  let remainder = version;
  for (let i = 0; i < 12; i += 1) {
    remainder = (remainder << 1) ^ (((remainder >>> 11) & 1) * 0x1f25);
  }
  const bits = (version << 12) | remainder;

  for (let i = 0; i < 18; i += 1) {
    const bit = getBit(bits, i);
    setFunctionModule(matrix, size - 11 + (i % 3), Math.floor(i / 3), bit);
    setFunctionModule(matrix, Math.floor(i / 3), size - 11 + (i % 3), bit);
  }
}

function drawCodewords(matrix, bits, mask) {
  const size = matrix.modules.length;
  let bitIndex = 0;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right -= 1;
    }

    for (let vertical = 0; vertical < size; vertical += 1) {
      const y = upward ? size - 1 - vertical : vertical;
      for (let column = 0; column < 2; column += 1) {
        const x = right - column;
        if (matrix.isFunction[y][x]) {
          continue;
        }
        const bit = bitIndex < bits.length ? bits[bitIndex] === 1 : false;
        matrix.modules[y][x] = bit !== getMaskBit(mask, x, y);
        bitIndex += 1;
      }
    }
    upward = !upward;
  }
}

function getMaskBit(mask, x, y) {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      throw new Error("지원하지 않는 마스크입니다.");
  }
}

function setFunctionModule(matrix, x, y, dark) {
  matrix.modules[y][x] = Boolean(dark);
  matrix.isFunction[y][x] = true;
}

function getBit(value, index) {
  return ((value >>> index) & 1) !== 0;
}

function getPenalty(modules) {
  const size = modules.length;
  let penalty = 0;

  for (let y = 0; y < size; y += 1) {
    penalty += getRunPenalty(modules[y]);
  }
  for (let x = 0; x < size; x += 1) {
    penalty += getRunPenalty(modules.map((row) => row[x]));
  }

  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const color = modules[y][x];
      if (
        color === modules[y][x + 1] &&
        color === modules[y + 1][x] &&
        color === modules[y + 1][x + 1]
      ) {
        penalty += 3;
      }
    }
  }

  for (let y = 0; y < size; y += 1) {
    penalty += getFinderPenalty(modules[y]);
  }
  for (let x = 0; x < size; x += 1) {
    penalty += getFinderPenalty(modules.map((row) => row[x]));
  }

  const darkCount = modules.flat().filter(Boolean).length;
  const total = size * size;
  penalty += Math.floor(Math.abs(darkCount * 20 - total * 10) / total) * 10;

  return penalty;
}

function getRunPenalty(line) {
  let penalty = 0;
  let runColor = line[0];
  let runLength = 1;

  for (let i = 1; i < line.length; i += 1) {
    if (line[i] === runColor) {
      runLength += 1;
    } else {
      if (runLength >= 5) {
        penalty += runLength - 2;
      }
      runColor = line[i];
      runLength = 1;
    }
  }
  if (runLength >= 5) {
    penalty += runLength - 2;
  }
  return penalty;
}

function getFinderPenalty(line) {
  const pattern = [true, false, true, true, true, false, true];
  let penalty = 0;

  for (let i = 0; i <= line.length - pattern.length; i += 1) {
    const matches = pattern.every((value, index) => line[i + index] === value);
    if (!matches) {
      continue;
    }
    const beforeIsLight =
      i >= 4 && line.slice(i - 4, i).every((value) => value === false);
    const afterIsLight =
      i + 11 <= line.length && line.slice(i + 7, i + 11).every((value) => value === false);
    if (beforeIsLight || afterIsLight) {
      penalty += 40;
    }
  }
  return penalty;
}

function matrixToSvg(matrix, options) {
  const {
    pixelSize = 320,
    quietZone = 4,
    foreground = "#111827",
    background = "#ffffff",
    style = "square",
    logoDataUrl = "",
    logoSizePercent = 18,
  } = options;
  const moduleCount = matrix.length + quietZone * 2;
  const moduleSize = pixelSize / moduleCount;
  const radius = style === "rounded" ? moduleSize * 0.34 : style === "dot" ? moduleSize / 2 : 0;
  const shapes = [];
  const logoMarkup = logoDataUrl
    ? getLogoMarkup(pixelSize, logoDataUrl, logoSizePercent, background)
    : "";

  matrix.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (!dark) {
        return;
      }
      const px = (x + quietZone) * moduleSize;
      const py = (y + quietZone) * moduleSize;
      shapes.push(
        `<rect x="${round(px)}" y="${round(py)}" width="${round(moduleSize)}" height="${round(
          moduleSize,
        )}" rx="${round(radius)}" fill="${escapeAttribute(foreground)}"/>`,
      );
    });
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${pixelSize} ${pixelSize}" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="${escapeAttribute(
    background,
  )}"/>${shapes.join("")}${logoMarkup}</svg>`;
}

function getLogoMarkup(pixelSize, logoDataUrl, logoSizePercent, background) {
  const logoSize = round(pixelSize * (logoSizePercent / 100));
  const padding = round(logoSize * 0.18);
  const boxSize = round(logoSize + padding * 2);
  const boxX = round((pixelSize - boxSize) / 2);
  const boxY = boxX;
  const imageX = round((pixelSize - logoSize) / 2);
  const imageY = imageX;

  return `<rect x="${boxX}" y="${boxY}" width="${boxSize}" height="${boxSize}" rx="${round(
    boxSize * 0.18,
  )}" fill="${escapeAttribute(background)}"/><image href="${escapeAttribute(
    logoDataUrl,
  )}" x="${imageX}" y="${imageY}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet"/>`;
}

function escapeAttribute(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function downloadBlob(filename, type, content) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function svgToPng(svg, size) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("PNG 변환에 실패했습니다."));
        }
      }, "image/png");
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("SVG 이미지를 불러오지 못했습니다."));
    };
    image.src = url;
  });
}

function escapeWifiValue(value) {
  return value.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replaceAll('"', '\\"');
}

function escapeVCardValue(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll(";", "\\;").replaceAll(",", "\\,");
}

function initApp() {
  const elements = {
    mode: document.querySelector("#qrMode"),
    modePanels: Array.from(document.querySelectorAll("[data-mode-panel]")),
    text: document.querySelector("#qrText"),
    wifiSsid: document.querySelector("#wifiSsid"),
    wifiSecurity: document.querySelector("#wifiSecurity"),
    wifiPassword: document.querySelector("#wifiPassword"),
    wifiHidden: document.querySelector("#wifiHidden"),
    emailTo: document.querySelector("#emailTo"),
    emailSubject: document.querySelector("#emailSubject"),
    emailBody: document.querySelector("#emailBody"),
    phoneNumber: document.querySelector("#phoneNumber"),
    vcardName: document.querySelector("#vcardName"),
    vcardOrg: document.querySelector("#vcardOrg"),
    vcardTitle: document.querySelector("#vcardTitle"),
    vcardPhone: document.querySelector("#vcardPhone"),
    vcardEmail: document.querySelector("#vcardEmail"),
    vcardUrl: document.querySelector("#vcardUrl"),
    errorLevel: document.querySelector("#errorLevel"),
    size: document.querySelector("#qrSize"),
    sizeValue: document.querySelector("#qrSizeValue"),
    quietZone: document.querySelector("#quietZone"),
    quietZoneValue: document.querySelector("#quietZoneValue"),
    moduleStyle: document.querySelector("#moduleStyle"),
    foreground: document.querySelector("#foregroundColor"),
    background: document.querySelector("#backgroundColor"),
    preview: document.querySelector("#qrPreview"),
    status: document.querySelector("#statusText"),
    reset: document.querySelector("#resetButton"),
    themeToggle: document.querySelector("#themeToggle"),
    downloadSvg: document.querySelector("#downloadSvg"),
    downloadPng: document.querySelector("#downloadPng"),
    copyPng: document.querySelector("#copyPng"),
    logoFile: document.querySelector("#logoFile"),
    logoSize: document.querySelector("#logoSize"),
    logoSizeValue: document.querySelector("#logoSizeValue"),
    clearLogo: document.querySelector("#clearLogo"),
    scanFile: document.querySelector("#scanFile"),
    scanResult: document.querySelector("#scanResult"),
  };
  let currentSvg = "";
  let currentSize = Number(elements.size.value);
  let currentSnapshot = null;
  let logoDataUrl = "";

  function setStatus(message, isError = false) {
    elements.status.textContent = message;
    elements.status.classList.toggle("error", isError);
  }

  function syncModePanels() {
    elements.modePanels.forEach((panel) => {
      panel.classList.toggle("active", panel.dataset.modePanel === elements.mode.value);
    });
  }

  function getFormFields() {
    return {
      text: elements.text.value.trim(),
      wifiSsid: elements.wifiSsid.value.trim(),
      wifiSecurity: elements.wifiSecurity.value,
      wifiPassword: elements.wifiPassword.value,
      wifiHidden: elements.wifiHidden.checked,
      emailTo: elements.emailTo.value.trim(),
      emailSubject: elements.emailSubject.value.trim(),
      emailBody: elements.emailBody.value.trim(),
      phoneNumber: elements.phoneNumber.value.trim(),
      vcardName: elements.vcardName.value.trim(),
      vcardOrg: elements.vcardOrg.value.trim(),
      vcardTitle: elements.vcardTitle.value.trim(),
      vcardPhone: elements.vcardPhone.value.trim(),
      vcardEmail: elements.vcardEmail.value.trim(),
      vcardUrl: elements.vcardUrl.value.trim(),
    };
  }

  function buildPayload() {
    const fields = getFormFields();

    switch (elements.mode.value) {
      case "wifi":
        if (!fields.wifiSsid) return "";
        return `WIFI:T:${fields.wifiSecurity};S:${escapeWifiValue(fields.wifiSsid)};P:${escapeWifiValue(
          fields.wifiPassword,
        )};H:${fields.wifiHidden ? "true" : "false"};;`;
      case "email": {
        if (!fields.emailTo) return "";
        const params = new URLSearchParams();
        if (fields.emailSubject) params.set("subject", fields.emailSubject);
        if (fields.emailBody) params.set("body", fields.emailBody);
        const query = params.toString();
        return `mailto:${fields.emailTo}${query ? `?${query}` : ""}`;
      }
      case "phone":
        return fields.phoneNumber ? `tel:${fields.phoneNumber}` : "";
      case "vcard":
        if (!fields.vcardName && !fields.vcardPhone && !fields.vcardEmail) return "";
        return [
          "BEGIN:VCARD",
          "VERSION:3.0",
          `FN:${escapeVCardValue(fields.vcardName)}`,
          fields.vcardOrg ? `ORG:${escapeVCardValue(fields.vcardOrg)}` : "",
          fields.vcardTitle ? `TITLE:${escapeVCardValue(fields.vcardTitle)}` : "",
          fields.vcardPhone ? `TEL:${escapeVCardValue(fields.vcardPhone)}` : "",
          fields.vcardEmail ? `EMAIL:${escapeVCardValue(fields.vcardEmail)}` : "",
          fields.vcardUrl ? `URL:${escapeVCardValue(fields.vcardUrl)}` : "",
          "END:VCARD",
        ]
          .filter(Boolean)
          .join("\n");
      case "text":
      default:
        return fields.text;
    }
  }

  function applyTheme(theme) {
    document.body.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Theme persistence is optional.
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("파일을 읽지 못했습니다."));
      reader.readAsDataURL(file);
    });
  }

  async function scanQrImage(file) {
    if (!("BarcodeDetector" in window)) {
      throw new Error("이 브라우저는 QR 이미지 읽기를 지원하지 않습니다.");
    }

    const detector = new BarcodeDetector({ formats: ["qr_code"] });
    const image = await createImageBitmap(file);
    const codes = await detector.detect(image);
    image.close();
    if (!codes.length) {
      throw new Error("이미지에서 QR 코드를 찾지 못했습니다.");
    }
    return codes[0].rawValue;
  }

  function render() {
    if (elements.sizeValue) elements.sizeValue.textContent = elements.size.value;
    if (elements.quietZoneValue) elements.quietZoneValue.textContent = elements.quietZone.value;
    if (elements.logoSizeValue) elements.logoSizeValue.textContent = elements.logoSize.value;

    const value = buildPayload();
    if (!value) {
      elements.preview.innerHTML = "";
      setStatus("내용을 입력하면 QR 코드가 생성됩니다.");
      currentSvg = "";
      currentSnapshot = null;
      return;
    }

    try {
      const qr = createQr(value, elements.errorLevel.value);
      currentSize = Number(elements.size.value);
      currentSvg = matrixToSvg(qr.matrix, {
        pixelSize: currentSize,
        quietZone: Number(elements.quietZone.value),
        foreground: elements.foreground.value,
        background: elements.background.value,
        style: elements.moduleStyle.value,
        logoDataUrl,
        logoSizePercent: Number(elements.logoSize.value),
      });
      elements.preview.innerHTML = currentSvg;
      currentSnapshot = {
        mode: elements.mode.value,
        payload: value,
        text: value,
        fields: getFormFields(),
        errorLevel: elements.errorLevel.value,
        size: currentSize,
        quietZone: Number(elements.quietZone.value),
        moduleStyle: elements.moduleStyle.value,
        foreground: elements.foreground.value,
        background: elements.background.value,
        logoSize: Number(elements.logoSize.value),
      };
      setStatus(`버전 ${qr.version} · ${qr.byteLength}바이트 · ${qr.size}×${qr.size} 모듈`);
    } catch (error) {
      elements.preview.innerHTML = "";
      setStatus(error.message, true);
      currentSvg = "";
      currentSnapshot = null;
    }
  }

  [
    elements.mode,
    elements.text,
    elements.wifiSsid,
    elements.wifiSecurity,
    elements.wifiPassword,
    elements.wifiHidden,
    elements.emailTo,
    elements.emailSubject,
    elements.emailBody,
    elements.phoneNumber,
    elements.vcardName,
    elements.vcardOrg,
    elements.vcardTitle,
    elements.vcardPhone,
    elements.vcardEmail,
    elements.vcardUrl,
    elements.errorLevel,
    elements.size,
    elements.quietZone,
    elements.moduleStyle,
    elements.foreground,
    elements.background,
    elements.logoSize,
  ].forEach((element) => element.addEventListener("input", render));

  elements.mode.addEventListener("change", () => {
    syncModePanels();
    render();
  });

  elements.reset.addEventListener("click", () => {
    elements.mode.value = "text";
    syncModePanels();
    elements.text.value = DEFAULT_TEXT;
    elements.wifiSsid.value = "";
    elements.wifiSecurity.value = "WPA";
    elements.wifiPassword.value = "";
    elements.wifiHidden.checked = false;
    elements.emailTo.value = "";
    elements.emailSubject.value = "";
    elements.emailBody.value = "";
    elements.phoneNumber.value = "";
    elements.vcardName.value = "";
    elements.vcardOrg.value = "";
    elements.vcardTitle.value = "";
    elements.vcardPhone.value = "";
    elements.vcardEmail.value = "";
    elements.vcardUrl.value = "";
    elements.errorLevel.value = "Q";
    elements.size.value = "320";
    elements.quietZone.value = "4";
    elements.moduleStyle.value = "square";
    elements.foreground.value = "#111827";
    elements.background.value = "#ffffff";
    elements.logoSize.value = "18";
    elements.logoFile.value = "";
    logoDataUrl = "";
    render();
  });

  elements.themeToggle.addEventListener("click", () => {
    applyTheme(document.body.classList.contains("dark") ? "light" : "dark");
  });

  elements.downloadSvg.addEventListener("click", () => {
    if (currentSvg) {
      downloadBlob("qr-code.svg", "image/svg+xml;charset=utf-8", currentSvg);
    }
  });

  elements.downloadPng.addEventListener("click", async () => {
    if (!currentSvg) {
      return;
    }
    try {
      const png = await svgToPng(currentSvg, currentSize);
      downloadBlob("qr-code.png", "image/png", png);
    } catch (error) {
      setStatus(error.message, true);
    }
  });

  elements.copyPng.addEventListener("click", async () => {
    if (!currentSvg) {
      return;
    }
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
      setStatus("이 브라우저는 이미지 클립보드 복사를 지원하지 않습니다.", true);
      return;
    }

    try {
      const png = await svgToPng(currentSvg, currentSize);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      setStatus("QR 이미지가 클립보드에 복사되었습니다.");
    } catch {
      setStatus("클립보드 복사 권한이 없거나 현재 환경에서 차단되었습니다.", true);
    }
  });

  elements.logoFile.addEventListener("change", async () => {
    const [file] = elements.logoFile.files;
    if (!file) {
      logoDataUrl = "";
      render();
      return;
    }

    try {
      logoDataUrl = await readFileAsDataUrl(file);
      elements.errorLevel.value = "H";
      render();
    } catch (error) {
      setStatus(error.message, true);
    }
  });

  elements.clearLogo.addEventListener("click", () => {
    elements.logoFile.value = "";
    logoDataUrl = "";
    render();
  });

  elements.scanFile.addEventListener("change", async () => {
    const [file] = elements.scanFile.files;
    if (!file) return;

    elements.scanResult.value = "";
    try {
      elements.scanResult.value = await scanQrImage(file);
      setStatus("QR 이미지를 읽었습니다.");
    } catch (error) {
      elements.scanResult.value = error.message;
      setStatus(error.message, true);
    }
  });

  try {
    applyTheme(localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light");
  } catch {
    applyTheme("light");
  }
  syncModePanels();
  render();
}

if (typeof document !== "undefined") {
  initApp();
}

if (typeof module !== "undefined") {
  module.exports = { createQr, matrixToSvg };
}
