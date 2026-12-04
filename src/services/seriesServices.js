import http from "./httpService";

// In teaching mode, saved image state and layout are shared across all projects
// by reading/writing them through a single "lite" project. Other modes keep the
// original per-project behavior.
function sharesStateAcrossProjects() {
  return http.mode() === "teaching";
}

export function getSignificantSeries(projectId, subjectId, studyId) {
  // Teaching mode shares image state/layout across projects via the "lite" project.
  if (sharesStateAcrossProjects()) projectId = "lite";
  return http.get(
    http.apiUrl() + "/projects/" +
    encodeURIComponent(projectId) +
    "/subjects/" +
    encodeURIComponent(subjectId) +
    "/studies/" +
    encodeURIComponent(studyId) + "/significantseries");
}

export function getSeries(projectId, subjectId, studyId, forceDicomweb, fm) {
  console.log(" getSeries ---> ", fm);
  // Lite mode has always read from "lite". Teaching mode also reads from "lite"
  // so the inline significanceOrder/pageOrder/displayState the series carry (the
  // saved view) come from the shared bucket and are visible across all projects.
  const shareState = sharesStateAcrossProjects();
  const useLite = http.mode() === "lite" || shareState;
  const endpointProject = useLite
    ? http.apiUrl() + "/projects/lite/subjects/"
    : http.apiUrl() + "/projects/" + encodeURIComponent(projectId) + "/subjects/";
  let endPoint = endpointProject + encodeURIComponent(subjectId) + "/studies/" + encodeURIComponent(studyId) + "/series?&filterDSO=true";
  endPoint = forceDicomweb ? endPoint + "&forceDicomweb=true" : endPoint;
  const request = http.get(endPoint);
  // Teaching mode fetched the shared view from "lite", but the backend stamps
  // projectID="lite" on each record. Restore the real projectID so downstream
  // annotation (AIM) fetches stay scoped to the project the series belong to —
  // only the saved view is shared, AIMs stick to their own project.
  if (shareState && projectId) {
    return request.then((res) => {
      if (res && Array.isArray(res.data)) {
        res.data = res.data.map((s) => (s ? { ...s, projectID: projectId } : s));
      }
      return res;
    });
  }
  return request;
}
export function getImageIds(series) {
  // Lite and teaching modes fetch images from the shared "lite" project so image
  // state and layout stay consistent across all projects.
  if (http.mode() === "lite" || sharesStateAcrossProjects()) {
    return http.get(
      http.apiUrl() +
      "/projects/lite/subjects/" +
      encodeURIComponent(series.patientID) +
      "/studies/" +
      encodeURIComponent(series.studyUID) +
      "/series/" +
      encodeURIComponent(series.seriesUID) +
      "/images"
    );
  } else {
    return http.get(
      http.apiUrl() +
      "/projects/" +
      encodeURIComponent(series.projectID) +
      "/subjects/" +
      encodeURIComponent(series.patientID) +
      "/studies/" +
      encodeURIComponent(series.studyUID) +
      "/series/" +
      encodeURIComponent(series.seriesUID) +
      "/images"
    );
  }
}

export function getMetadata(url) {
  return http.get(url + "/metadata");
}

//  seems like this doesn"t belong to here but olny services know details about paths&server side
export function getWadoImagePath(studyUid, seriesUid, imageId, subpath = "pacs", format = "RS") {
  /* We assume that the PACS/DICOMweb server will respond to both WADO-RS (wadors) and 
  WADO-URI (wadouri)requests. The main distinction between the two paths should be in the 
  inclusion of loader names in the endpoints: wadors uses a loader name in the path, such as 
  http://mydicomweb.com/wadors, while wadouri uses wado in the path, such as http://mydicomweb.com/wado. */

  const wadoUrl = http.wadoUrl();
  if (format === "RS" && wadoUrl.includes("wadors"))
    return (
      wadoUrl +
      "/" + subpath + "/studies/" +
      encodeURIComponent(studyUid) +
      "/series/" +
      encodeURIComponent(seriesUid) +
      "/instances/" +
      imageId
    );
  else
    return (
      wadoUrl.replace('/wadors', '/wado') + "/" + subpath +
      "/?requestType=WADO&studyUID=" +
      encodeURIComponent(studyUid) +
      "&seriesUID=" +
      encodeURIComponent(seriesUid) +
      "&objectUID=" +
      imageId
    );
}

// replace the uri path with rs for now. we should be able to handle both somehow
export function getWadoRSImagePath(studyUid, seriesUid, imageId) {
  return (
    http.wadoUrl() +
    "/studies/" +
    encodeURIComponent(studyUid) +
    "/series/" +
    encodeURIComponent(seriesUid) +
    "/instances/" +
    imageId
  );
}

export function getImageArrayBuffer(path) {
  let url = http.wadoUrl() + path;
  url = url.replace("wadouri:", "");
  return http.get(url, { responseType: "arraybuffer" });
}
export function downloadSeries(projectID, body) {
  projectID = projectID || "lite";
  const url =
    http.apiUrl() +
    "/projects/" +
    encodeURIComponent(projectID) +
    "/series/download" +
    "?format=stream&includeAims=true";
  return http.post(url, body, { responseType: "blob" });
}

export function getSegmentation(series, imageId) {
  const { studyUID, seriesUID } = series;
  const url = getWadoImagePath(studyUID, seriesUID, imageId, undefined, "URI")
    .replace("wadouri:", "")
    .replace("wadors:", "");
  return http.get(url, { responseType: "arraybuffer" });
}

export function deleteSeries(series, delSys) {
  const { projectID, patientID, studyUID, seriesUID } = series;
  const url =
    http.apiUrl() +
    "/projects/" +
    encodeURIComponent(projectID) +
    "/subjects/" +
    encodeURIComponent(patientID) +
    "/studies/" +
    encodeURIComponent(studyUID) +
    "/series/" +
    encodeURIComponent(seriesUID) +
    delSys;
  return http.delete(url);
}

export function saveSeries(
  projectID,
  subjectID,
  studyID,
  abbreviation,
  description
) {
  const url =
    http.apiUrl() +
    "/projects/" +
    encodeURIComponent(projectID) +
    "/subjects/" +
    encodeURIComponent(subjectID) +
    "/studies/" +
    encodeURIComponent(studyID) +
    "/series/" +
    abbreviation;

  return http.put(url, { description });
}

export function uploadFileToSeries(formData, config, series) {
  let { projectID, subjectID, studyUID, seriesUID } = series;
  projectID = projectID || "lite";
  subjectID = subjectID ? subjectID : series.patientID;
  const url = `${http.apiUrl()}/projects/${encodeURIComponent(
    projectID
  )}/subjects/${encodeURIComponent(subjectID)}/studies/${encodeURIComponent(
    studyUID
  )}/series/${encodeURIComponent(seriesUID)}/files`;
  return http.post(url, formData, config);
}

export function updateTagsOfSeries(
  projectID,
  subjectID,
  studyUID,
  seriesUID,
  applyPatient,
  applyStudy,
  body
) {
  const url = `${http.apiUrl()}/projects/${encodeURIComponent(
    projectID
  )}/subjects/${encodeURIComponent(subjectID)}/studies/${encodeURIComponent(
    studyUID
  )}/series/${encodeURIComponent(
    seriesUID
  )}?editTags=true&applyPatient=${applyPatient}&applyStudy=${applyStudy}`;
  return http.put(url, body);
}

export function getSingleSeries(projectId, subjectId, studyUID, seriesUID) {
  return http.get(
    http.apiUrl() +
    "/projects/" +
    encodeURIComponent(projectId) +
    "/subjects/" +
    encodeURIComponent(subjectId) +
    "/studies/" +
    encodeURIComponent(studyUID) +
    "/series/" +
    encodeURIComponent(seriesUID)
  );
}

export function setSignificantSeries(projectId, subjectId, studyUID, body, force) {
  // Teaching mode shares image state/layout across projects via the "lite" project.
  if (sharesStateAcrossProjects()) projectId = "lite";
  let url =
    http.apiUrl() +
    "/projects/" +
    encodeURIComponent(projectId) +
    "/subjects/" +
    encodeURIComponent(subjectId) +
    "/studies/" +
    encodeURIComponent(studyUID) +
    "/significantSeries";

  if (force) url = `${url}?force=true`;
  return http.put(url, body);
}
