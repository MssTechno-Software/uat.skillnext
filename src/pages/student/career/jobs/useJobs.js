// Loads one page of job listings (GET /api/jobs/{region}) for the given query.

import { useEffect, useState } from "react";
import { getJobs } from "../../../../api/jobs.api";
import { getApiErrorMessage } from "../../../../utils/apiErrorHandler";

export function useJobs(region, { q = "", location = "", page = 1, perPage = 10, sort = "", fullTime = false, maxDaysOld = null, workMode = "", category = "", salaryMin = null } = {}) {
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState({ key: null });

  const requestKey = JSON.stringify([region, q, location, page, perPage, sort, fullTime, maxDaysOld, workMode, category, salaryMin, reload]);
  const loading = result.key !== requestKey;

  useEffect(() => {
    let active = true;

    getJobs(region, { q, location, page, perPage, sort, fullTime, maxDaysOld, workMode, category, salaryMin })
      .then((data) => {
        if (active) setResult({ key: requestKey, data });
      })
      .catch((error) => {
        if (active) {
          setResult({
            key: requestKey,
            error: getApiErrorMessage(error, "Job listings are unavailable right now."),
            status: error?.response?.status ?? null,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [region, q, location, page, perPage, sort, fullTime, maxDaysOld, workMode, category, salaryMin, requestKey]);

  return {
    loading,
    data: loading ? null : result.data || null,
    error: loading ? "" : result.error || "",
    status: loading ? null : result.status ?? null,
    retry: () => setReload((value) => value + 1),
  };
}
