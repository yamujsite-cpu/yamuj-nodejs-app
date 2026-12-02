import assert from "node:assert/strict";
import {
  sanitizeDescriptionMiddleware,
  sanitizeDocumentDescription,
  sanitizeRichText,
} from "../utils/sanitizeRichText.js";
import {
  validateBlogUpdatePayload,
  validateProjectUpdatePayload,
} from "../utils/validateSafeUpdate.js";

process.env.CLOUDINARY_CLOUD_NAME = "yamuj";

const imageUrl =
  "https://res.cloudinary.com/yamuj/image/upload/v1/media/example.webp";

function retainsImage(url: string) {
  return /<img\b/.test(sanitizeRichText(`<img src="${url}" alt="Example">`));
}

// Cloudinary images must use the configured account and exact delivery path.
assert.equal(retainsImage(imageUrl), true);
assert.equal(
  retainsImage(
    "https://res.cloudinary.com/yamuj/image/upload/c_fill,w_320/v123/media/example.webp",
  ),
  true,
);
assert.equal(
  retainsImage("https://res.cloudinary.com/another/image/upload/v1/example.webp"),
  false,
);
assert.equal(
  retainsImage("https://cdn.example.com/yamuj/image/upload/v1/example.webp"),
  false,
);
assert.equal(
  retainsImage("http://res.cloudinary.com/yamuj/image/upload/v1/example.webp"),
  false,
);
assert.equal(
  retainsImage("https://res.cloudinary.com/yamuj/upload/image/v1/example.webp"),
  false,
);
assert.equal(
  retainsImage("https://res.cloudinary.com/yamuj/other/image/upload/example.webp"),
  false,
);
assert.equal(
  retainsImage("https://res.cloudinary.com/yamuj/image/upload/example.svg"),
  false,
);
assert.equal(
  retainsImage("https://res.cloudinary.com/yamuj/image/upload/f_svg/example"),
  false,
);
assert.equal(retainsImage("javascript:alert(1)"), false);
assert.equal(retainsImage("data:image/png;base64,abc"), false);
assert.equal(retainsImage("//res.cloudinary.com/yamuj/image/upload/v1/example.webp"), false);

delete process.env.CLOUDINARY_CLOUD_NAME;
assert.equal(retainsImage(imageUrl), false);
process.env.CLOUDINARY_CLOUD_NAME = "";
assert.equal(retainsImage(imageUrl), false);
process.env.CLOUDINARY_CLOUD_NAME = "yamuj";

const safeHtml =
  `<h2>Heading</h2><p><strong>Bold</strong> and <em>italic</em> <s>text</s></p>` +
  `<ul><li>One</li></ul><ol><li>Two</li></ol><blockquote>Quote</blockquote>` +
  `<hr><img src="${imageUrl}" alt="Example" data-media-id="media-1">`;

const unsafeHtml =
  `<script>alert(1)</script><p onclick="alert(1)">Safe</p>` +
  `<img src="javascript:alert(1)" onerror="alert(1)">` +
  `<img src="data:image/svg+xml;base64,PHN2Zz4=" alt="bad">` +
  `<img src="https://res.cloudinary.com/yamuj/image/upload/malicious.svg">` +
  `<iframe src="https://attacker.example"></iframe><object></object>` +
  `<embed src="https://attacker.example"><svg onload="alert(1)"></svg>` +
  `<p style="position:fixed">Text</p>`;

function runMiddleware(body: Record<string, unknown>) {
  let continued = false;
  sanitizeDescriptionMiddleware(
    { body } as never,
    {} as never,
    () => {
      continued = true;
    },
  );
  assert.equal(continued, true);
}

function runUpdateGuard(
  middleware: typeof validateBlogUpdatePayload,
  body: Record<string, unknown>,
) {
  let continued = false;
  let error: unknown;
  middleware(
    { body } as never,
    {} as never,
    (nextError?: unknown) => {
      continued = !nextError;
      error = nextError;
    },
  );
  return { continued, error };
}

// Safe rich text emitted by the configured editor remains semantic and readable.
const sanitizedSafe = sanitizeRichText(safeHtml);
assert.match(sanitizedSafe, /<h2>Heading<\/h2>/);
assert.match(sanitizedSafe, /<strong>Bold<\/strong>/);
assert.match(sanitizedSafe, /<em>italic<\/em>/);
assert.match(sanitizedSafe, /<ul><li>One<\/li><\/ul>/);
assert.match(sanitizedSafe, /<img src="https:\/\/res\.cloudinary\.com\/yamuj\/image\/upload/);

// Active content, unsafe URLs, SVG, and style/event attributes are removed.
const sanitizedUnsafe = sanitizeRichText(unsafeHtml);
assert.doesNotMatch(sanitizedUnsafe, /script|onclick|onerror|javascript:|data:|iframe|object|embed|svg|style=/i);
assert.match(sanitizedUnsafe, /<p>Safe<\/p>/);
assert.match(sanitizedUnsafe, /<p>Text<\/p>/);

// The same middleware used by Blog and Project create/update routes sanitizes both locales only.
const createPayload = {
  title: { en: "Untouched title", ar: "عنوان بدون تغيير" },
  description: { en: unsafeHtml, ar: safeHtml },
};
runMiddleware(createPayload);
assert.equal(createPayload.title.en, "Untouched title");
assert.doesNotMatch(createPayload.description.en, /script|onclick|javascript:/i);
assert.match(createPayload.description.ar, /<h2>Heading<\/h2>/);

const updatePayload = { description: { en: unsafeHtml, ar: unsafeHtml } };
runMiddleware(updatePayload);
assert.doesNotMatch(updatePayload.description.en, /script|onclick|javascript:/i);
assert.doesNotMatch(updatePayload.description.ar, /script|onclick|javascript:/i);

// Blog and Project dashboard payloads pass the guard before sanitization.
const validBlogUpdateBody = {
  title: { en: "Updated", ar: "محدث" },
  description: { en: unsafeHtml, ar: unsafeHtml },
  video: "",
  isPublished: true,
};
const validBlogUpdate = runUpdateGuard(
  validateBlogUpdatePayload,
  validBlogUpdateBody,
);
assert.equal(validBlogUpdate.continued, true);
runMiddleware(validBlogUpdateBody);
assert.doesNotMatch(validBlogUpdateBody.description.en, /script|onclick|javascript:/i);
assert.doesNotMatch(validBlogUpdateBody.description.ar, /script|onclick|javascript:/i);

const validProjectUpdateBody = {
  description: { en: unsafeHtml, ar: unsafeHtml },
  clientName: "Yamuj",
  backgroundImage: imageUrl,
  showInHome: false,
};
const validProjectUpdate = runUpdateGuard(
  validateProjectUpdatePayload,
  validProjectUpdateBody,
);
assert.equal(validProjectUpdate.continued, true);
runMiddleware(validProjectUpdateBody);
assert.doesNotMatch(validProjectUpdateBody.description.en, /script|onclick|javascript:/i);
assert.doesNotMatch(validProjectUpdateBody.description.ar, /script|onclick|javascript:/i);

// Operators, dotted paths, nested operator objects, and unknown fields never
// call next(), so they cannot reach findByIdAndUpdate.
for (const body of [
  { $set: { description: { en: unsafeHtml, ar: unsafeHtml } } },
  { $unset: { description: "" } },
  { $inc: { isPublished: 1 } },
  { "description.en": unsafeHtml },
  { description: { en: { $set: unsafeHtml }, ar: unsafeHtml } },
  { $rename: { title: "description" } },
  { unsupportedField: "value" },
]) {
  const result = runUpdateGuard(validateBlogUpdatePayload, body);
  assert.equal(result.continued, false);
  assert.equal(
    result.error instanceof Error ? result.error.message : undefined,
    "Invalid update payload",
  );
}

const projectOperator = runUpdateGuard(validateProjectUpdatePayload, {
  $push: { description: unsafeHtml },
});
assert.equal(projectOperator.continued, false);

// Response protection applies to localized values without mutating the original record.
const record = { _id: "record-1", description: { en: unsafeHtml, ar: safeHtml } };
const publicResponse = sanitizeDocumentDescription(record);
const adminResponse = sanitizeDocumentDescription(record);
assert.doesNotMatch(publicResponse.description.en, /script|onclick|javascript:/i);
assert.doesNotMatch(adminResponse.description.en, /script|onclick|javascript:/i);
assert.match(publicResponse.description.ar, /<h2>Heading<\/h2>/);
assert.match(record.description.en, /<script>/);

console.log("sanitizeRichText tests passed");
