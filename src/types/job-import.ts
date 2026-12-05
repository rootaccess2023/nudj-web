/**
 * What the API could read from a shared job posting (POST /job-imports).
 * Any field it couldn't find is null; `url` is always there (LinkedIn links
 * come back as the clean /jobs/view/<id> link).
 */
export type JobImport = {
  title: string | null;
  company: string | null;
  location: string | null;
  url: string;
};

export type JobImportResponse = { job_import: JobImport };
