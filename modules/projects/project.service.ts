import {
  createDocument,
  deleteDocument,
  getAllDocuments,
  getAllPublishedDocuments,
  getSingleDocument,
  getSinglePublishedDocument,
  updateDocument,
} from "../../utils/handlersFactory.js";
import ProjectModel from "./projectModel.js";

/**
 * @desc Get All Projects
 * @route GET /api/projects
 * @access Public
 */
export const getAllProjects = getAllPublishedDocuments(ProjectModel, null, true);

/**
 * @desc Get Single Project
 * @route GET /api/projects/:id
 * @access Public
 */
export const getSingleProject = getSinglePublishedDocument(ProjectModel, null, true);

/** @desc Get all Projects, including drafts @route GET /api/projects/admin */
export const getAllProjectsForAdmin = getAllDocuments(ProjectModel, null, true);

/** @desc Get any Project, including drafts @route GET /api/projects/admin/:id */
export const getSingleProjectForAdmin = getSingleDocument(ProjectModel, null, true);

/**
 * @desc Create A Project
 * @route POST /api/projects
 * @access Private
 */
export const createProject = createDocument(ProjectModel, true);

/**
 * @desc Update A Project
 * @route PUT /api/projects/:id
 * @access Private
 */
export const updateProject = updateDocument(ProjectModel, true);

/**
 * @desc Delete A Project
 * @route DELETE /api/projects/:id
 * @access Private
 */
export const deleteProject = deleteDocument(ProjectModel);
