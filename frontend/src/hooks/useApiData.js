import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { getErrorMessage } from '../utils/apiError.js';

export function useApiData(path, params) {
  const requestKey = JSON.stringify([path, params ?? {}]);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ key: null, version: -1 });

  useEffect(() => {
    let active = true;
    const [url, query] = JSON.parse(requestKey);
    api
      .get(url, { params: query })
      .then((response) => {
        if (active) setResult({ key: requestKey, version, data: response.data, error: '' });
      })
      .catch((error) => {
        if (active) setResult({ key: requestKey, version, data: null, error: getErrorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [requestKey, version]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  const loading = result.key !== requestKey;

  return { loading, data: loading ? null : result.data, error: loading ? '' : result.error, reload };
}
