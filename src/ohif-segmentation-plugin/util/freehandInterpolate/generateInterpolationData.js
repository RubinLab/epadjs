import {
  globalImageIdSpecificToolStateManager,
  getToolState,
} from "cornerstone-tools";

const globalToolStateManager = globalImageIdSpecificToolStateManager;

/**
 * generateInterpolationList - Generate the list of contours to interpolate,
 * including whether they are new contours, or interpolated contours that need
 * to be updated.
 *
 * @param  {object} toolData The tool data of the freehand3D contour.
 * @return {object} An object containing the ROIContourData and the
 * interpolationList.
 */
export default function (toolData, element) {
  const ROIContourUid = toolData.ROIContourUid;
  const imageIds = _getImageIdsOfActiveSeries(element);
  const ROIContourData = _getROIContourData(imageIds, ROIContourUid);
  const extent = _getExtentOfRegion(ROIContourData);
  const sliceEdited = _getSlicePositionOfToolData(ROIContourData, toolData.uid);

  const interpolationList = [];

  // Set when a slice that needs interpolating can't be filled because one of
  // its bounding slices holds more than one contour for this ROI. In that case
  // _getBoundingPair returns undefined (it can't know which contour to use), so
  // the fill is skipped. We surface this to the caller to warn the user instead
  // of silently doing nothing.
  let ambiguous = false;

  // Check if contours between the extent can be interpolated.
  for (let i = extent[0] + 1; i <= extent[1] - 1; i++) {
    if (_sliceNeedsInterpolating(ROIContourData, i)) {
      const contourPair = _getBoundingPair(i, extent, ROIContourData);

      if (!contourPair) {
        ambiguous = true;
      } else if (
        contourPair[0] === sliceEdited ||
        contourPair[1] === sliceEdited
      ) {
        _appendinterpolationList(contourPair, interpolationList);
      }
    }
  }

  // 1-based image numbers (matching the viewport's image # field) of every
  // slice that holds more than one contour for this ROI - these are what make
  // interpolation ambiguous, and what the user needs to clean up.
  const multiContourImageNumbers = ROIContourData.reduce((acc, slice, idx) => {
    if (slice.contours && slice.contours.length > 1) acc.push(idx + 1);
    return acc;
  }, []);

  return {
    ROIContourData,
    interpolationList,
    ambiguous,
    multiContourImageNumbers,
  };
}

/**
 * _getSlicePositionOfToolData - Finds the slice that was edited.
 *
 * @param  {type} ROIContourData description
 * @param  {type} polygonUid     description
 * @return {type}                description
 */
function _getSlicePositionOfToolData(ROIContourData, polygonUid) {
  for (let i = 0; i < ROIContourData.length; i++) {
    if (ROIContourData[i].contours) {
      const contours = ROIContourData[i].contours;

      for (let j = 0; j < contours.length; j++) {
        if (contours[j].uid === polygonUid) {
          return i;
        }
      }
    }
  }

  return;
}

/**
 * _getImageIdsOfActiveSeries - returns an array of the imageIds for the current
 * active series.
 *
 * @return {String[]} An array of imageIds.
 */

function _getImageIdsOfActiveSeries(element) {
  const stackToolState = getToolState(element, "stack");

  return stackToolState.data[0].imageIds;
}

/**
 * _getROIContourData - Generates a list of the slice locations of the 2D
 * polygons that make up the ROIContour.
 *
 * @param  {String[]} imageIds  An array of Image Ids.
 * @param  {type} ROIContourUid The UID of the ROIContour.
 * @return {object[]}           The list of contour locations in the stack.
 */

function _getROIContourData(imageIds, ROIContourUid) {
  const ROIContourData = [];
  const toolStateManager = globalToolStateManager.saveToolState();

  for (let i = 0; i < imageIds.length; i++) {
    const imageId = imageIds[i];
    const imageToolState = toolStateManager[imageId];

    if (!imageToolState || !imageToolState.FreehandRoi3DTool) {
      ROIContourData.push({
        imageId,
      });
    } else {
      const contours = imageToolState.FreehandRoi3DTool.data.filter(
        (contour) => {
          // Ignore degenerate contours (a stray 1-2 point polygon from an
          // accidental click): they have no area, aren't visible, and would
          // otherwise make a single-polygon slice look ambiguous and block
          // interpolation.
          const numPoints =
            contour.handles && contour.handles.points
              ? contour.handles.points.length
              : 0;
          return contour.ROIContourUid === ROIContourUid && numPoints >= 3;
        }
      );

      const contoursOnSlice = {
        imageId,
      };

      if (contours.length) {
        contoursOnSlice.contours = contours;
      }

      ROIContourData.push(contoursOnSlice);
    }
  }

  return ROIContourData;
}

/**
 * _getExtentOfRegion - Returns a 2 element array with the slice locations of
 * top and bottom polygon of the ROIContour.
 *
 * @param  {object} ROIContourData  Data on the slice location of contours
 *                                  for the ROIContour.
 * @return {Number[]}               The slice locations of the top and bottom
 *                                  polygon of the ROIContour.
 */

function _getExtentOfRegion(ROIContourData) {
  const extent = [];

  for (let i = 0; i < ROIContourData.length; i++) {
    if (ROIContourData[i].contours) {
      extent.push(i);
      break;
    }
  }

  for (let i = ROIContourData.length - 1; i >= 0; i--) {
    if (ROIContourData[i].contours) {
      extent.push(i);
      break;
    }
  }

  return extent;
}

/**
 * _sliceNeedsInterpolating - Check whether there are no contours on this
 * slice, or one which is an interpolated contour.
 *
 * @param  {object} ROIContourData  Data on the slice location of contours
 *                                  for the ROIContour.
 * @param  {Number} sliceIndex      The slice index.
 * @return {boolean}                Whether or not the slice needs interpolating.
 */
function _sliceNeedsInterpolating(ROIContourData, sliceIndex) {
  return (
    !ROIContourData[sliceIndex].contours ||
    (ROIContourData[sliceIndex].contours.length === 1 &&
      ROIContourData[sliceIndex].contours[0].interpolated)
  );
}

/**
 * _appendinterpolationList - If the contour on slice i can be updated, add it to the
 * interpolationList.
 *
 * @param  {Number} sliceIndex      The slice index.
 * @param  {Number[]} extent        The extent of slice occupancy of the
 *                                  ROIContour.
 * @param  {object[]} ROIContourData  Data for the slice location of contours
 *                                  for the ROIContour.
 * @param  {object[]} interpolationList The list of contours to be interpolated.
 * @return {null}
 */
function _appendinterpolationList(contourPair, interpolationList) {
  if (!interpolationList[contourPair[0]]) {
    interpolationList[contourPair[0]] = {
      pair: contourPair,
      list: _getList(contourPair[0], contourPair[1]),
    };
  }
}

// function _getList(start, end) {
//   return [...Array(end - start).keys()].map(v => start + v + 1);
// }

function _getList(start, end) {
  return [...Array(end - (start + 1)).keys()].map((v) => start + v + 1);
}

/**
 * _getBoundingPair - Given the slice index and extent of the ROIContour,
 * get the pair of polygons to use for interpolation of the slice. Returns
 * undefined if there is an ambiguity and interpolation can't take place.
 *
 * @param  {Number} sliceIndex   The slice index.
 * @param  {Number[]} extent        The extent of slice occupancy of the
 *                                  ROIContour.
 * @param  {object[]} ROIContourData  Data for the slice location of contours
 *                                  for the ROIContour.
 * @return {Number[] || undefined}  The pair of slice indicies, or undefined if
 * the contours to use for interpolation is ambiguous.
 */

function _getBoundingPair(sliceIndex, extent, ROIContourData) {
  let contourPair = [];
  let canInterpolate = true;

  // Check for nearest lowest sliceIndex containing contours.
  for (let i = sliceIndex - 1; i >= extent[0]; i--) {
    if (ROIContourData[i].contours) {
      const contours = ROIContourData[i].contours;

      if (contours[0].interpolated) {
        // This contour is interpolated. We need to
        // Find a solid contour to interpolate from.
        continue;
      }

      if (contours.length > 1) {
        canInterpolate = false;
      }

      // Found single, non interpolated contour to interpolate from.
      contourPair.push(i);
      break;
    }
  }

  if (!canInterpolate) {
    return;
  }

  // Check for nearest upper sliceIndex containing contours.
  for (let i = sliceIndex + 1; i <= extent[1]; i++) {
    if (ROIContourData[i].contours) {
      const contours = ROIContourData[i].contours;

      if (contours[0].interpolated) {
        // This contour is interpolated. We need to
        // Find a solid contour to interpolate from.
        continue;
      }

      if (contours.length > 1) {
        canInterpolate = false;
      }

      contourPair.push(i);
      break;
    }
  }

  if (!canInterpolate) {
    return;
  }

  return contourPair;
}
