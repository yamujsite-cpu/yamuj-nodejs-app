import type { NextFunction, Request, Response } from "express";
import apiError from "./appError.js";
import { FAIL } from "./statusTexts.js";

type FieldRule = "boolean" | "string" | "localized";
type UpdateRules = Record<string, FieldRule>;

const BLOG_UPDATE_FIELDS: UpdateRules = {
  title: "localized",
  description: "localized",
  image: "string",
  video: "string",
  showInHome: "boolean",
  isPublished: "boolean",
};

const PROJECT_UPDATE_FIELDS: UpdateRules = {
  title: "localized",
  description: "localized",
  clientName: "string",
  video: "string",
  category: "string",
  showInHome: "boolean",
  isPublished: "boolean",
  backgroundImage: "string",
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isLocalizedString(value: unknown) {
  if (!isPlainObject(value)) return false;

  const keys = Object.keys(value);
  return (
    keys.length > 0 &&
    keys.every((key) => (key === "en" || key === "ar") && typeof value[key] === "string")
  );
}

function isAllowedValue(value: unknown, rule: FieldRule) {
  if (rule === "localized") return isLocalizedString(value);
  return typeof value === rule;
}

/**
 * Rejects Mongo update operators, dotted paths, and fields outside the
 * dashboard payload contract before they can reach findByIdAndUpdate.
 */
function createSafeUpdateMiddleware(rules: UpdateRules) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!isPlainObject(req.body) || Object.keys(req.body).length === 0) {
      return next(apiError.create("Invalid update payload", 400, FAIL));
    }

    for (const [field, value] of Object.entries(req.body)) {
      if (
        field.startsWith("$") ||
        field.includes(".") ||
        !(field in rules) ||
        !isAllowedValue(value, rules[field])
      ) {
        return next(apiError.create("Invalid update payload", 400, FAIL));
      }
    }

    next();
  };
}

export const validateBlogUpdatePayload = createSafeUpdateMiddleware(
  BLOG_UPDATE_FIELDS,
);
export const validateProjectUpdatePayload = createSafeUpdateMiddleware(
  PROJECT_UPDATE_FIELDS,
);
