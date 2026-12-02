import expressAsyncHandler from "express-async-handler";
import { Model } from "mongoose";
import apiError from "./appError.js";
import { ERROR, SUCCESS } from "./statusTexts.js";
import { sanitizeDocumentDescription } from "./sanitizeRichText.js";

export const localizeDocument = (
  document: any,
  locale: string,
  fields: string[] = ["title", "subtitle", "description"],
) => {
  const obj = document.toObject ? document.toObject() : document;

  fields.forEach((field) => {
    if (obj[field] && typeof obj[field] === "object") {
      obj[field] = obj[field][locale] ?? obj[field];
    }
  });

  return obj;
};

const serializeDocument = (
  document: any,
  locale: string,
  sanitizeDescriptions = false,
) =>
  localizeDocument(
    sanitizeDescriptions ? sanitizeDocumentDescription(document) : document,
    locale,
  );

export const getAllDocuments = (
  Model: Model<any>,
  populate?: string | null,
  sanitizeDescriptions = false,
) =>
  expressAsyncHandler(async (req, res) => {
    const { page = 1, limit = 10 } = req.query;

    const pageNumber = parseInt(page as string) || 1;
    const limitNumber = parseInt(limit as string) || 10;

    const skip = (pageNumber - 1) * limitNumber;

    // Locale
    const locale = req.headers["locale"] as string;

    // Filters
    const filters = { ...req.query };

    const excludedFields = ["page", "sort", "limit", "fields", "keyword"];

    excludedFields.forEach((field) => delete filters[field]);

    let queryString = JSON.stringify(filters);

    queryString = queryString.replace(
      /\b(gte|gt|lte|lt)\b/g,
      (match) => `$${match}`,
    );

    const mongooseFilters = JSON.parse(queryString);

    let query = Model.find(mongooseFilters, { __v: false })
      .skip(skip)
      .limit(limitNumber);

    if (populate) {
      query = query.populate(populate);
    }

    const documents = await query;

    const localizedDocuments = documents.map((document) =>
      serializeDocument(document, locale, sanitizeDescriptions),
    );

    const countDocuments = await Model.countDocuments(mongooseFilters);

    res.status(200).json({
      status: SUCCESS,
      message: "Documents retrieved successfully",
      data: {
        documents: localizedDocuments,
        pagination: {
          currentPage: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(countDocuments / limitNumber),
          results: localizedDocuments.length,
          total: countDocuments,
        },
      },
    });
  });

/**
 * Public collection handler. The publishing constraint is deliberately applied
 * on the server after query parsing so callers cannot override it with query
 * parameters such as `?isPublished=false`.
 */
export const getAllPublishedDocuments = (
  Model: Model<any>,
  populate?: string | null,
  sanitizeDescriptions = false,
) =>
  expressAsyncHandler(async (req, res) => {
    const { page = 1, limit = 10 } = req.query;
    const pageNumber = parseInt(page as string) || 1;
    const limitNumber = parseInt(limit as string) || 10;
    const skip = (pageNumber - 1) * limitNumber;
    const locale = req.headers["locale"] as string;
    const filters = { ...req.query };
    const excludedFields = [
      "page",
      "sort",
      "limit",
      "fields",
      "keyword",
      "isPublished",
    ];

    excludedFields.forEach((field) => delete filters[field]);

    const queryString = JSON.stringify(filters).replace(
      /\b(gte|gt|lte|lt)\b/g,
      (match) => `$${match}`,
    );
    const mongooseFilters = {
      ...JSON.parse(queryString),
      isPublished: true,
    };

    let query = Model.find(mongooseFilters, { __v: false })
      .skip(skip)
      .limit(limitNumber);

    if (populate) {
      query = query.populate(populate);
    }

    const documents = await query;
    const localizedDocuments = documents.map((document) =>
      serializeDocument(document, locale, sanitizeDescriptions),
    );
    const countDocuments = await Model.countDocuments(mongooseFilters);

    res.status(200).json({
      status: SUCCESS,
      message: "Documents retrieved successfully",
      data: {
        documents: localizedDocuments,
        pagination: {
          currentPage: pageNumber,
          limit: limitNumber,
          totalPages: Math.ceil(countDocuments / limitNumber),
          results: localizedDocuments.length,
          total: countDocuments,
        },
      },
    });
  });

export const getSingleDocument = (
  Model: Model<any>,
  populate?: string | null,
  sanitizeDescriptions = false,
) =>
  expressAsyncHandler(async (req, res, next) => {
    const { id } = req.params;

    const locale = req.headers["locale"] as string;

    let query = Model.findById(id);

    if (populate) {
      query = query.populate(populate);
    }

    const document = await query;

    if (!document) {
      const error = apiError.create(
        `Document not found with id: ${id}`,
        404,
        ERROR,
      );

      return next(error);
    }

    const localizedDocument = serializeDocument(
      document,
      locale,
      sanitizeDescriptions,
    );

    res.status(200).json({
      status: SUCCESS,
      message: "Document retrieved successfully",
      data: {
        document: localizedDocument,
      },
    });
  });

/**
 * Retrieves a document by id and optionally applies the publication filter
 * requested by public website clients via `?isPublished=true`.
 */
export const getSingleDocumentWithPublicationQuery = (
  Model: Model<any>,
  populate?: string | null,
  sanitizeDescriptions = false,
) =>
  expressAsyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const locale = req.headers["locale"] as string;
    const filters: Record<string, unknown> = { _id: id };

    if (req.query.isPublished === "true") {
      filters.isPublished = true;
    }

    let query = Model.findOne(filters);

    if (populate) {
      query = query.populate(populate);
    }

    const document = await query;

    if (!document) {
      return next(
        apiError.create(`Document not found with id: ${id}`, 404, ERROR),
      );
    }

    res.status(200).json({
      status: SUCCESS,
      message: "Document retrieved successfully",
      data: { document: serializeDocument(document, locale, sanitizeDescriptions) },
    });
  });

/** Public single-document handler that returns drafts as the standard 404. */
export const getSinglePublishedDocument = (
  Model: Model<any>,
  populate?: string | null,
  sanitizeDescriptions = false,
) =>
  expressAsyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const locale = req.headers["locale"] as string;
    let query = Model.findOne({ _id: id, isPublished: true });

    if (populate) {
      query = query.populate(populate);
    }

    const document = await query;

    if (!document) {
      return next(
        apiError.create(`Document not found with id: ${id}`, 404, ERROR),
      );
    }

    res.status(200).json({
      status: SUCCESS,
      message: "Document retrieved successfully",
      data: { document: serializeDocument(document, locale, sanitizeDescriptions) },
    });
  });

export const createDocument = (Model: Model<any>, sanitizeDescriptions = false) =>
  expressAsyncHandler(async (req, res) => {
    const document = await Model.create(req.body);

    res.status(201).json({
      status: SUCCESS,
      message: "Document created successfully",
      data: {
        document: sanitizeDescriptions ? sanitizeDocumentDescription(document) : document,
      },
    });
  });

export const updateDocument = (Model: Model<any>, sanitizeDescriptions = false) =>
  expressAsyncHandler(async (req, res, next) => {
    const { id } = req.params;

    const document = await Model.findByIdAndUpdate(id, req.body, { new: true });

    if (!document) {
      const error = apiError.create(
        `Document not found with id: ${id}`,
        404,
        ERROR,
      );
      return next(error);
    }

    res.status(200).json({
      status: SUCCESS,
      message: "Document updated successfully",
      data: {
        document: sanitizeDescriptions ? sanitizeDocumentDescription(document) : document,
      },
    });
  });

export const deleteDocument = (Model: Model<any>) =>
  expressAsyncHandler(async (req, res, next) => {
    const { id } = req.params;

    const document = await Model.findByIdAndDelete(id);

    if (!document) {
      const error = apiError.create(
        `Document not found with id: ${id}`,
        404,
        ERROR,
      );
      return next(error);
    }

    res.status(204).json({
      status: SUCCESS,
      message: "Document deleted successfully",
    });
  });
