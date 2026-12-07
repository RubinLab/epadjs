import React, { Component } from "react";
import Form from "react-bootstrap/Form";
import cornerstone from "cornerstone-core";
import cornerstoneTools from "cornerstone-tools";
import * as cornerstoneWADOImageLoader from "cornerstone-wado-image-loader";
import * as dcmjs from "dcmjs";
import _ from "lodash";
import CornerstoneViewport from "react-cornerstone-viewport";
import { FaExpandArrowsAlt, FaPen, FaTag, FaTimes, FaRegSquare, FaCheckSquare, FaChevronLeft, FaChevronRight } from "react-icons/fa";
import { FaScissors } from "react-icons/fa6";
// NOTE: design called for RiExpandDiagonalSFill, which is only in react-icons
// >=5. We're on 4.12, so use the closest available diagonal-expand icon.
import { MdOpenInFull } from "react-icons/md";
import { unstable_batchedUpdates } from "react-dom";
import { connect } from "react-redux";
import { Redirect } from "react-router";
import { withRouter } from "react-router-dom";
import PropagateLoader from "react-spinners/PropagateLoader";
import { deleteAnnotation, getAnnotation } from "../../services/annotationServices";
import { getSignificantSeries, setSignificantSeries } from "../../services/seriesServices";
import { shareStudies } from "../../services/shareService";
import { refreshToken } from "../../services/authService";
import { getImageMetadata } from "../../services/imageServices";
import {
  getImageIds,
  getMetadata,
  getSegmentation,
  getSeries,
  getWadoImagePath
} from "../../services/seriesServices";
import { getStudiesOfWorklist } from "../../services/worklistServices";
import RightsideBar from "../RightsideBar/RightsideBar";
import ToolMenu from "../ToolMenu/ToolMenu";
import { getMarkups, setMarkupsOfAimActive } from "../aimEditor/Helpers";
import {
  aimDelete,
  changeActivePort,
  clearAimId,
  clearGrid,
  clearMultiFrameAimJumpFlags,
  clearSelection,
  closeSerie,
  getSingleSerie,
  jumpToAim,
  setSegLabelMapIndex,
  setSeriesData,
  setMammogramPage,
  setMammogramSeries,
  clearMammogramSeries,
  setPageOrder,
  setPageOrderSeries,
  toggleAllOverlays,
  setAllOverlays,
  // fillSeriesDescfullData
  updateGridWithMultiFrameInfo,
  updateImageId,
  updateSubpath
} from "../annotationsList/action";
import { openSeriesInDisplay, getSignificanceOrderedSeries } from "../common/openSeriesHelper";
import { isSupportedModality } from "../../Utils/aid.js";
import { arrow } from "./Arrow";
import { bidirectional } from "./Bidirectional";
import { circle } from "./Circle";
import { freehand } from "./Freehand";
import { line } from "./Line";
import { probe } from "./Probe";
import "./flex.css";
import "./viewport.css";
// import { isThisSecond } from "date-fns/esm";
import { toast } from "react-toastify";
import SeriesDropDown from "./SeriesDropDown";
import getVPDimensions from "./ViewportCalculations";
import SeriesOrderModal from "./SeriesOrderModal";

let mode;
let wadoUrl;
let maxPort;

const tools = [
  { name: "Wwwc", modeOptions: { mouseButtonMasks: 1 } },
  { name: "Pan", modeOptions: { mouseButtonMasks: 1 } },
  {
    name: "Zoom",
    configuration: {
      minScale: 0.3,
      maxScale: 25,
      preventZoomOutsideImage: true,
    },
    modeOptions: { mouseButtonMasks: [1, 2] },
  },
  { name: "Probe", modeOptions: { mouseButtonMasks: 1 }, mode: "passive" },
  { name: "Length", modeOptions: { mouseButtonMasks: 1 }, mode: "passive" },
  {
    name: "ArrowAnnotate",
    modeOptions: { mouseButtonMasks: 1 },
    mode: "passive",
  },
  // {
  //   name: "EllipticalRoi",
  //   configuration: {
  //     showMinMax: true
  //   }
  // },
  // {
  //   name: "RectangleRoi",
  //   configuration: {
  //     showMinMax: true
  //   }
  // },
  {
    name: "CircleRoi",
    configuration: {
      showMinMax: true,
    },
    modeOptions: { mouseButtonMask: 1 },
    mode: "passive",
  },
  { name: "Angle" },
  { name: "Rotate" },
  { name: "WwwcRegion" },
  {
    name: "FreehandRoi",
    configuration: {
      showMinMax: true,
    },
    modeOptions: { mouseButtonMask: [1] },
    mode: "passive",
  },
  {
    name: "FreehandRoiSculptor",
    modeOptions: { mouseButtonMask: 1 },
    mode: "passive",
  },
  // {
  //   name: "FreehandRoi3DTool",
  //   modeOptions: { mouseButtonMask: 1 },
  //   mode: "passive",
  // },
  // {
  //   name: "FreehandRoi3DSculptorTool",
  //   modeOptions: { mouseButtonMask: 1 },
  //   mode: "passive",
  // },
  { name: "Eraser" },
  {
    name: "Bidirectional",
    modeOptions: { mouseButtonMask: 1 },
    mode: "passive",
  },
  // { name: "Brush3DTool" },
  { name: "StackScroll", modeOptions: { mouseButtonMask: 1 } },
  { name: "PanMultiTouch" },
  { name: "ZoomTouchPinch" },
  { name: "StackScrollMouseWheel", mode: "active" },
  { name: "StackScrollMultiTouch" },

  { name: "SphericalBrush", modeOptions: { mouseButtonMask: 1 } },
  { name: "CircleScissors", modeOptions: { mouseButtonMask: 1 } },
  { name: "FreehandScissors", modeOptions: { mouseButtonMask: 1 } },
  // { name: "RectangleScissors", modeOptions: { mouseButtonMask: 1 } },

  { name: "CorrectionScissors", modeOptions: { mouseButtonMask: 1 } },
  { name: "CorrectionScissors", modeOptions: { mouseButtonMask: 1 } },
  { name: "DragProbe",  modeOptions: { mouseButtonMask: 1 }},
];

const mapStateToProps = (state) => {
  return {
    series: state.annotationsListReducer.openSeries,
    seriesAddition: state.annotationsListReducer.openSeriesAddition,
    loading: state.annotationsListReducer.loading,
    activePort: state.annotationsListReducer.activePort,
    aimList: state.annotationsListReducer.aimsList,
    aimSegLabelMaps: state.annotationsListReducer.aimSegLabelMaps,
    subpath: state.annotationsListReducer.subpath,
    multiFrameAimJumpData: state.annotationsListReducer.multiFrameAimJumpData,
    otherSeriesAimsList: state.annotationsListReducer.otherSeriesAimsList,
    templates: state.annotationsListReducer.templates,
    showAnnotations: state.annotationsListReducer.showAnnotations,
    lastLocation: state.annotationsListReducer.lastLocation,
    projectMap: state.annotationsListReducer.projectMap,
    showingPHI: state.annotationsListReducer.showingPHI,
    mammogramSeries: state.annotationsListReducer.mammogramSeries,
    mammogramPageIndex: state.annotationsListReducer.mammogramPageIndex,
    pageOrderSeries: state.annotationsListReducer.pageOrderSeries,
    currentPageOrder: state.annotationsListReducer.currentPageOrder,
    isAllOverlayHidden: state.annotationsListReducer.isAllOverlayHidden,
  };
};

class DisplayView extends Component {
  constructor(props) {
    super(props);
    mode = sessionStorage.getItem("mode");
    wadoUrl = sessionStorage.getItem("wadoUrl");
    maxPort = sessionStorage.getItem("maxPort");
    this.viewportRefs = {};
    // this.viewportListenersAttached = {};
    // internal state for scrolling
    this.isScrolling = false;
    this.activeButtons = null; // 1 = left, 2 = right
    this.lastY = 0;

    this.state = {
      width: "100%",
      height: "100%",
      hiding: false,
      data: [],
      isLoading: true,
      selectedAim: undefined,
      dirty: false,
      refs: props.refs,
      showAnnDetails: true,
      hasSegmentation: false,
      activeLabelMapIndex: 0,
      aimLabelMaps: {},
      seriesLabelMaps: {},
      redirect: this.props.series.length < 1 ? true : false,
      containerHeight: 0,
      tokenRefresh: null,
      activeTool: "",
      wwwc: {},
      multiFrameData: {},
      templateType: "",
      multiFrameAimJumped: false,
      dataIndexMap: {},
      aimEdited: false,
      isVisible: true,
      selectedPorts: new Set(),
      mammoExpanded: false,
      hiddenPorts: new Set(),
      expandedOrder: null,
      trimMode: false,
      trimmedDimensions: {},
      showReorderModal: false,
      showSaveStatusWarning: false,
      pendingSaveStatusData: null,
      sharing: false,
    };
  }

  formInvertMap = (buttonClicked, index, reset, clearGrid) => {
    const { series, seriesAddition, activePort } = this.props;
    let invertMap = sessionStorage.getItem("invertMap");
    invertMap = invertMap ? JSON.parse(invertMap) : {};
    if (buttonClicked) invertMap[index] = !invertMap[index];
    else if (clearGrid) invertMap = {};
    else if (reset) {
        const isPET = series[activePort].examType === 'PET' || seriesAddition[activePort].examType === 'PET';
        const isNM = series[activePort].examType === 'NM' || seriesAddition[activePort].examType === 'NM';
        const isPT = series[activePort].examType === 'PT' || seriesAddition[activePort].examType === 'PT';
        invertMap[activePort] = isPET || isNM || isPT;
    } else {
      series.forEach((el, i) => {
        const isPET = el.examType === 'PET' || seriesAddition[i].examType === 'PET';
        const isNM = el.examType === 'NM' || seriesAddition[i].examType === 'NM';
        const isPT = el.examType === 'PT' || seriesAddition[i].examType === 'PT';
        invertMap[i] = isPET || isNM || isPT || invertMap[i];
      });
    }
    sessionStorage.setItem("invertMap", JSON.stringify(invertMap));

    // Writing to sessionStorage alone does not repaint the canvas; the stored
    // invert is only picked up on the next cornerstoneimagerendered event (scroll,
    // tool change, reload). When the user clicks Invert, apply it to the viewport
    // immediately so the change is visible right away.
    if (buttonClicked) {
      const enabled = cornerstone.getEnabledElements()[index];
      if (enabled && enabled.element) {
        const element = enabled.element;
        const viewport = cornerstone.getViewport(element);
        if (viewport) {
          viewport.invert = !!invertMap[index];
          cornerstone.setViewport(element, viewport);
          cornerstone.updateImage(element);
        }
      }
    }
  };

  setWwwc = (ww, wc) => {
    this.setState({ wwwc: { ww, wc } });
  };

  _explicitlyReset = new Set();
  _savedDisplayStates = new Map();

  componentDidMount() {
    const { series, onSwitchView } = this.props;
    // if (series.length < 1) {
    //   onSwitchView('search');
    // }
    // MG images are large (~40MB each); raise the cache ceiling to prevent
    // eviction loops that cause annotation flickering on mammograms.
    cornerstone.imageCache.setMaximumSizeBytes(2 * 1024 * 1024 * 1024); // 2GB
    this.props.dispatch(clearSelection());
    this.getViewports();
    this._explicitlyReset.clear();
    this._savedDisplayStates.clear();
    sessionStorage.setItem('invertMap', JSON.stringify({}));
    sessionStorage.setItem('imgStatus', JSON.stringify([]));
    this.applyDisplayStateToSession();
    this.restoreGlobalOverlay();
    this.getData(undefined, undefined, "componentDidMount");
    this.formInvertMap();
    if (series.length > 0) {
      this.setSubComponentHeights();
      window.addEventListener("resize", (e) => this.setSubComponentHeights(e));
    }
    window.addEventListener("markupSelected", this.handleMarkupSelected);
    window.addEventListener("markupCreated", this.handleMarkupCreated);
    window.addEventListener("toggleAnnotations", this.toggleAnnotations);
    // window.addEventListener("updateWL", this.updateWL);
    window.addEventListener("updateImageStatus", this.updateImageStatus);
    window.addEventListener("updateImageLayer", this.updateImageLayer);
    window.addEventListener(
      "deleteViewportImageStatus",
      this.deleteViewportImageStatus
    );
    window.addEventListener(
      "resetViewportImageStatus",
      this.resetViewportImageStatus
    );
    window.addEventListener("resetReplacedViewport", this.resetReplacedViewport);
    window.addEventListener("jumpToAimImage", this.jumpToAimImage);
    window.addEventListener("editAim", this.editAimHandler);
    window.addEventListener("deleteAim", this.deleteAimHandler);
    window.addEventListener("keydown", this.handleKeyPressed);
    window.addEventListener("saveTemplateType", this.saveTemplateType);
    window.addEventListener("unfuse", this.unFuseBeforeClose);
    
    if (this.props.keycloak && series && series.length > 0) {
      const tokenRefresh = setInterval(this.checkTokenExpire, 500);
      this.setState({ tokenRefresh });
    }
    // const element = document.getElementById("petViewport");
    // console.log("element is", cornerstone);
    // cornerstone.enable(element);
    // this.props.closeLeftMenu();
  }

  mouseupStopScroll = () => {
    this.isScrolling = false;
  };

  handleEditedAimSaved = () => {
    // check if the state 
  }

  forceRefreshForMF = () => {
    const { seriesAddition, activePort } = this.props;
    const { aimID } = seriesAddition[activePort];
    const { frameData, multiFrameMap } = seriesAddition[activePort];
    let image = frameData && frameData[aimID] ? frameData[aimID][0] : null;
    if (!image) return false;
    const imageArr = image.split("/frames/");
    const mfIndex =  seriesAddition[activePort].multiFrameMap[imageArr[0]];
    if (mfIndex && mfIndex > 0) return false;
    else return true;
  }

  checkImgAnnsFilled = (oldSeries, newSeries) => {   
    try { 
      if (oldSeries && newSeries)
        for (let i = 0; i < newSeries.length; i++) {
          if (oldSeries[i] && !oldSeries[i].imageAnnotations && newSeries[i] && !!newSeries[i].imageAnnotations) {
            return true;
          }
        }
      return false; }
    catch (err) {
      console.error(err)
    }
  }

  async componentDidUpdate(prevProps, prevState) {
    const {
      pid,
      series,
      activePort,
      aimList,
      multiFrameAimJumpData,
      seriesAddition,
      loading,
      otherSeriesAimsList,
      showAnnotations
    } = this.props;

    // Auto-untrim if the layout drops to a single viewport while trim is active
    // (e.g. maximizing a viewport or closing down to one open series), since trim
    // corrupts the view with nothing to fit against.
    if (this.state.trimMode) {
      const openViewportCount = Array.isArray(series) ? series.filter(Boolean).length : 0;
      if (openViewportCount <= 1 || this.state.hiding) {
        this.setState({ trimMode: false, trimmedDimensions: {} });
      }
    }

    const {
      series: prevSeries,
      seriesAddition: prevSeriesAddition,
      activePort: prevActivePort,
      aimList: prevAimList,
      loading: prevLoading,
      otherSeriesAimsList: prevOther
    } = prevProps;

    if (this.props.series.length < 1) {
      this.props.history.push(this.props.lastLocation);
      return;
    }

    // Restore the global overlay flag when a study's significant series load
    // (or change). pageOrderSeries is stable across prev/next, so this does not
    // override an in-session overlay toggle while paging.
    if (prevProps.pageOrderSeries !== this.props.pageOrderSeries) {
      this.restoreGlobalOverlay();
    }

    // Clear mammogram dot selections when a new study replaces the current one.
    if (prevProps.mammogramSeries !== this.props.mammogramSeries &&
        (this.state.selectedPorts.size > 0 || this.state.mammoExpanded)) {
      this.clearMammoSelection();
    }

    const { projectID, studyUID } = series[activePort];
    let { seriesUID } = series[activePort];
    if (cornerstone.getEnabledElements()[activePort]) {
      const element = cornerstone.getEnabledElements()[activePort]['element'];
      const activeLayer = cornerstone.getActiveLayer(element);
      const isFused = !!activeLayer;
      // it is fused get the correct series UID
      if (isFused) {
        seriesUID = activeLayer.image.imageId.split('/series/')[1].split('/')[0];
      }
    }
    
    const oldAimsExist = prevOther[projectID] && prevOther[projectID][studyUID];
    const newAimsExist = otherSeriesAimsList[projectID] && otherSeriesAimsList[projectID][studyUID];

    const oldOtherAimsLength = oldAimsExist ? prevOther[projectID][studyUID].reduce((all, item) => {
      all = all + item[2].length;
      return all;
    }, 0) : 0;

    const newOtherAimsLength = newAimsExist ? otherSeriesAimsList[projectID][studyUID].reduce((all, item) => {
      all = all + item[2].length;
      return all;
    }, 0) : 0;

    const studyAimsLengthChanged = oldOtherAimsLength !== newOtherAimsLength;
    const newAimsListLen = aimList[seriesUID] ? Object.keys(aimList[seriesUID]).length : 0;
    const oldAimsListLen = prevAimList[seriesUID] ? Object.keys(prevAimList[seriesUID]).length : 0;

    let aimsDeletedOrSaved;
    let currentAimsCalc;
    let prevAimsCalc;
    if (seriesAddition[activePort]) {
      currentAimsCalc = seriesAddition[activePort].numberOfAnnotations;
    }
    if (prevProps.seriesAddition[activePort]) {
      prevAimsCalc = prevProps.seriesAddition[activePort].numberOfAnnotations;
    }
    // prevProps.seriesAddition[activePort].numberOfAnnotations;
    aimsDeletedOrSaved = currentAimsCalc !== prevAimsCalc;
    const aimEditSaved = this.state.aimEdited && prevLoading && !loading;
    const imgAnnsLoaded = this.checkImgAnnsFilled(prevSeriesAddition, seriesAddition);
    const rerenderAims =
      newAimsListLen !== oldAimsListLen || aimsDeletedOrSaved || aimEditSaved || studyAimsLengthChanged || imgAnnsLoaded || (showAnnotations && !prevProps.showAnnotations);

    // TODO: check if loading/true-false control is required for the first condition

    const active = !!seriesAddition[activePort];
    const prevActive = !!prevSeriesAddition[activePort];
    const aimIDChanged = active && prevActive ? seriesAddition[activePort].aimID !== prevSeriesAddition[activePort].aimID : false;
    const sameSeries = active && prevActive ? seriesAddition[activePort].seriesUID === prevSeriesAddition[activePort].seriesUID : false;    
    const refreshPage = sameSeries && aimIDChanged && active.multiFrameData ? this.forceRefreshForMF() : false;
    const prevActiveFrameDataMissing = prevActive && !(!!prevProps.seriesAddition[activePort].frameData);
    const frameDataFilled = !!seriesAddition[activePort].frameData;
    // const seriesReplaced = prevProps.seriesAddition[activePort].seriesUID !== seriesAddition[activePort].seriesUID;
    const sameLength = prevProps.seriesAddition.length === seriesAddition.length;
    const seriesReplaced = (!!prevProps.seriesAddition[activePort] && prevProps.seriesAddition[activePort].seriesUID !== seriesAddition[activePort].seriesUID) && sameLength;
    const mfAimJumpDataFilled =  prevProps.multiFrameAimJumpData !== multiFrameAimJumpData && multiFrameAimJumpData && multiFrameAimJumpData[0];
    const newMFAimToJump = `${series[activePort].aimID}` !== this.state.multiFrameAimJumped;
    const samePortControl = activePort === prevActivePort && active && prevActive;

    const isInitialIndex = prevProps.seriesAddition[activePort] && prevProps.seriesAddition[activePort].multiFrameIndex === undefined && this.props.seriesAddition[activePort].multiFrameIndex === null;
    const mfChanged = samePortControl && (prevProps.seriesAddition[activePort].multiFrameIndex !== this.props.seriesAddition[activePort].multiFrameIndex && !isInitialIndex) && this.props.seriesAddition[activePort].multiFrameIndex === null;
    // Switching between two multiframe series that share a seriesUID (e.g. via the
    // series dropdown): seriesReplaced is false (UID unchanged) and mfChanged only
    // covers the null case, so neither reloads. Detect a real index switch to a
    // numeric multiFrameIndex on the same port/UID so the new stack loads.
    const mfIndexSwitched = samePortControl &&
      prevProps.seriesAddition[activePort].seriesUID === this.props.seriesAddition[activePort].seriesUID &&
      prevProps.seriesAddition[activePort].multiFrameIndex !== this.props.seriesAddition[activePort].multiFrameIndex &&
      typeof this.props.seriesAddition[activePort].multiFrameIndex === 'number' &&
      !isNaN(this.props.seriesAddition[activePort].multiFrameIndex);

    if ( (mfAimJumpDataFilled && newMFAimToJump) || (prevActiveFrameDataMissing && frameDataFilled && multiFrameAimJumpData && multiFrameAimJumpData[0])) {
      await this.setState({ isLoading: true });
      this.getViewports();
      this.getData(`${multiFrameAimJumpData[0]}-${activePort}`, multiFrameAimJumpData[1], `didupdate 1`);
      this.formInvertMap();
      this.props.dispatch(clearMultiFrameAimJumpFlags());
      // this.setState({ multiFrameAimJumped: null });
      // } else if (
      //   (prevProps.series !== this.props.series &&
      //     prevProps.loading === true &&
      //     this.props.loading === false) ||
      //   (prevProps.series.length !== this.props.series.length &&
      //     this.props.loading === false)
      // ) {
    } else if (prevProps.series.length < series.length || refreshPage || seriesReplaced || (prevActiveFrameDataMissing && frameDataFilled) || mfChanged || mfIndexSwitched) {
      await this.setState({ isLoading: true });
      this.getViewports();
      let mfIndex = null;
      let frame = null;
      const seriesAdded = !!(!prevProps.seriesAddition[activePort] && seriesAddition[activePort]);
      if ( active && (seriesAdded || seriesReplaced) && seriesAddition[activePort].multiFrameIndex || mfChanged || mfIndexSwitched) {
        mfIndex = `${seriesAddition[activePort].multiFrameIndex}-${activePort}`;
        frame = 0;
      }
      this.applyDisplayStateToSession();
      this.getData(mfIndex, frame, "didupdated 2", refreshPage);
      this.formInvertMap();
    }
    // This is to handle late loading of aimsList from store but it also calls get Data
    // each time visibility of aims change
    // else if (rerenderAims) {
      else if (rerenderAims) {
      this.renderAims(false);
      //TODO: check if filling aimsList process changes openseries
      // if chanes sever that data from openseries
      // refresh only cornerstone by calling this.renderAims();
    } 
    if (this.state.fusion && prevSeries.length < series.length) {
      window.dispatchEvent(new CustomEvent("unfuse", { detail: { source: 'open' } }));
    }

    // 1. When loading finishes → viewports first appear
    if (prevState.isLoading && !this.state.isLoading) {
      this.attachListenersToAllViewports();
      return;
    }

    const dataChanged = seriesReplaced || series.length !== prevSeries.length;

    if (!this.state.isLoading && dataChanged) {
      this.attachListenersToAllViewports();
    }
  }

  attachListenersToAllViewports = () => {
    const count = this.state.data.length;
    // console.log("attaching listeners to:", count, "viewports");
    for (let i = 0; i < count; i++) {
      this.attachScrollListeners(i);
    }
  };

  attachScrollListeners = (i) => {
    const container = this.viewportRefs[i]?.current;
    if (!container) return;
  
    const el = container.children[1];
    if (!el) return;
  
    this.detachScrollListenersFor(i);

    el.addEventListener("mousedown", this.mousedownAndScroll);
    el.addEventListener("mousemove", this.handleMouseMove);
    el.addEventListener("mouseup", this.mouseupStopScroll);
    el.addEventListener("mouseleave", this.mouseupStopScroll);
    el.addEventListener("contextmenu", this.preventContextMenu);  
    console.log("✓ listeners attached to viewport", i);
  }

  detachScrollListenersFor = (i) => {
    const container = this.viewportRefs[i]?.current;
    if (!container) return;
  
    const el = container.children[1];
    if (!el) return;
  
    el.removeEventListener("mousedown", this.mousedownAndScroll);
    el.removeEventListener("mousemove", this.mousemoveScroll);
    el.removeEventListener("mouseup", this.mouseupStopScroll);
    el.removeEventListener("mouseleave", this.mouseupStopScroll);
    el.removeEventListener("contextmenu", this.preventContextMenu);
    console.log("✓ listeners detached from viewport", i);
  };

  preventContextMenu = (e) => {
    e.preventDefault();
  }

  detachScrollListeners = () => {
    if (!this.viewportRefs) return;

    Object.keys(this.viewportRefs).forEach((key) => {
      const ref = this.viewportRefs[key];
      if (!ref || !ref.current) return;
  
      const container = ref.current;
  
      // Cornerstone element is the second child
      const el = container.children[1];
      if (!el) return;
  
      // Remove all listeners we added
      el.removeEventListener("mousedown", this.mousedownAndScroll);
      el.removeEventListener("mousemove", this.handleMouseMove);
      el.removeEventListener("mouseup", this.mouseupStopScroll);
      el.removeEventListener("mouseleave", this.mouseupStopScroll);
      el.removeEventListener("contextmenu", this.preventContextMenu);
  
      // Clear flag so they can be re-attached later if needed
      // this.viewportListenersAttached[key] = false;
    });
  
    console.log("✓ All scroll listeners detached from all viewportRefs");
  };
  

  componentWillUnmount() {
    window.removeEventListener("markupSelected", this.handleMarkupSelected);
    window.removeEventListener("markupCreated", this.handleMarkupCreated);
    window.removeEventListener("toggleAnnotations", this.toggleAnnotations);
    // window.removeEventListener("updateWL", this.updateWL);
    window.removeEventListener("updateImageStatus", this.updateImageStatus);
    window.removeEventListener("updateImageLayer", this.updateImageLayer);
    window.removeEventListener(
      "resetViewportImageStatus",
      this.resetViewportImageStatus
    );
    window.removeEventListener("resetReplacedViewport", this.resetReplacedViewport);
    window.removeEventListener(
      "deleteViewportImageStatus",
      this.deleteViewportImageStatus
    );
    window.removeEventListener("jumpToAimImage", this.jumpToAimImage);
    window.removeEventListener("editAim", this.editAimHandler);
    window.removeEventListener("deleteAim", this.deleteAimHandler);
    window.removeEventListener("resize", this.setSubComponentHeights);
    window.removeEventListener("keydown", this.handleKeyPressed);
    window.removeEventListener("getTemplateType", this.saveTemplateType);
    window.removeEventListener("unfuse", this.unFuseBeforeClose);
    
    this.detachScrollListeners();

    // clear all aimID of openseries so aim editor doesn't open next time
    this.props.dispatch(clearAimId());
    clearInterval(this.state.tokenRefresh);
  }

  saveTemplateType = (data) => {
    this.setState({ templateType: data.detail });
  };

  handleKeyPressed = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
    }
    if (event.key === "Escape") {
      const evnt = new CustomEvent("escPressed", {
        cancelable: true,
      });
      window.dispatchEvent(evnt);
    }
    // i => info
    // Ignore text-entry fields, but not the image scrollbar (a range input
    // retains focus after scrolling, which would otherwise swallow shortcuts).
    if (
      (event.target.nodeName !== "INPUT" || event.target.type === "range") &&
      event.target.nodeName !== "TEXTAREA"
    ) {
      if (event.keyCode == 73 && event.ctrlKey) {
        this.toggleOverlay();
      } else if (event.keyCode === 88) {
        this.hideShow(this.props.activePort)
      }
    }
  };

  mousedownAndScroll = (event) => {
    const element = this.getActiveElement();

    // Ensure click is inside active viewport
    if (!element || !element.contains(event.target)) {
      return;
    }
    const activeTool = sessionStorage.getItem("activeTool");
    if (activeTool && activeTool !== 'Noop') {
      console.log("Tool is active, scrolling not allowed");
      return; 
    }
    if (event.buttons === 3) {
      event.preventDefault(); // prevent context menu for right-click  
      this.isScrolling = true;
      this.lastY = event.clientY;  
      this.activeButtons = event.buttons;
    }
  }

  handleMouseMove = (evt) => {
    const { activePort } = this.props;
    const viewport = this.state.data[activePort];
    const imageIndex = viewport?.stack?.currentImageIdIndex ?? null;
    const limit = viewport?.stack?.imageIds?.length ?? 0;
    if (!this.isScrolling || imageIndex === null || limit === 0) return;

    // If user released button, stop
    if (evt.buttons !== this.activeButtons) {
      this.isScrolling = false;
      this.activeButtons = null;
      return;
    }

    const deltaY = evt.clientY - this.lastY;

    // small threshold so tiny jitters don't spam scroll
    if (Math.abs(deltaY) < 3) return;

    const isMovingDown = deltaY > 0;
  
    if (isMovingDown) {  
      if (imageIndex >= 0 && imageIndex < limit - 1) this.jumpToImage(imageIndex + 1, activePort);
    } else if (imageIndex > 0) 
      this.jumpToImage(imageIndex - 1, activePort);

    this.lastY = evt.clientY;
  };


  // Sets the activeTool state getting it from session storage
  handleActiveTool = () => {
    const activeTool = sessionStorage.getItem("activeTool");
    if (activeTool && activeTool !== this.state.activeTool)
      this.setState({ activeTool });
  };

  jumpToAims = () => {
    const { series, seriesAddition } = this.props;
    const newData = this.state.data.map((port, i) => {
      const serie = series[i];
      if (serie && serie.aimID && port && port.stack) {
        const { imageIds } = port.stack;
        const imageIndex = this.getImageIndex(seriesAddition[i], imageIds);
        return { ...port, stack: { ...port.stack, currentImageIdIndex: parseInt(imageIndex, 10) } };
      }
      return port;
    });
    this.setState({ data: newData });
  };

  checkTokenExpire = async () => {
    const { keycloak } = this.props;
    if (keycloak.isTokenExpired(5)) {
      window.alert("Are you still editing?");
      await this.updateToken(keycloak, 5);
    }
  };

  updateToken = async () => {
    try {
      clearInterval(this.state.tokenRefresh);
      await refreshToken(this.props.keycloak, 5);
      const tokenRefresh = setInterval(this.checkTokenExpire, 1000);
      this.setState({ tokenRefresh });
    } catch (err) {
      console.error(err);
    }
  };

  removeSynchronizers = () => {
    cornerstone.getEnabledElements().forEach(({ element }) => {
        this.state.fusion.synchronizers.forEach(synchronizer => {
            synchronizer.remove(element);
            synchronizer.enabled = false;
        })
    });
  };
  
  // it is not being used
  // fuse = (petElement, ctElement) => {
  //   const { ctOptions, petOptions } = this.getOptions();
  //   cornerstone.purgeLayers(ctElement);
  //   const petImage = cornerstone.getImage(petElement);
  //   const ctImage = cornerstone.getImage(ctElement);
  //   if (!ctImage || !petImage)
  //       return false;
  //   const ctLayerId = cornerstone.addLayer(ctElement, ctImage, ctOptions);
  //   const petLayerId = cornerstone.addLayer(ctElement, petImage, petOptions);
  //   cornerstone.updateImage(ctElement);
  //   if (this.state.selectedLayer === "PET")
  //       cornerstone.setActiveLayer(ctElement, petLayerId);
  //   else cornerstone.setActiveLayer(ctElement, ctLayerId);
  //   this.setState({ ctLayerId, petLayerId });
  //   this.props.onFuseUnfuse(true, this.state.CT, this.state.PT, ctLayerId, petLayerId, this.synchronizers, this.newImage);
  //   return true;
  // };

  teleportAnnotations = (unfuse, ctElement, petElement) => {
    try {
      const stackToolState = cornerstoneTools.getToolState(ctElement, "stack");
      const petStackToolState = cornerstoneTools.getToolState(petElement, "stack");

      const ctImageIds = stackToolState.data[0].imageIds;
      const petImageIds = petStackToolState.data[0].imageIds;

      const ctImage = ctImageIds[0];
      const petImage = petImageIds[0];

      let segMod = cornerstoneTools.getModule("segmentation");
      const petSeg = segMod.state.series[petImage];
      if (petSeg && !unfuse) {
          segMod.state.series = { ...segMod.state.series, [ctImage]: petSeg };
      }
      else {
          delete segMod.state.series.ctImage; //its unfuse and delete the seg from pet
      }
    } catch (err) {
      console.error(err);
    }
  }

  newImageFuse = (event, close) => {
    try {
        const newImageElement = event.detail.element;
        const { PT, CT } = this.state.fusion;
        const petElement = cornerstone.getEnabledElements()[PT]?.element;
        const ctElement = cornerstone.getEnabledElements()[CT]?.element;
        if (ctElement && petElement) {
            if (newImageElement === ctElement) this.fuse(petElement, ctElement);
            else if (newImageElement === petElement) this.teleportAnnotations(true, ctElement, petElement);
        }
    } catch (error) {
        console.error(error);
    }
  };

  unFuseBeforeClose = (evt) => {
    // console.log('unfuse', this.state.fusion);
    if (!!this.state.fusion) {
      // window.removeEventListener("newImage");
      window.removeEventListener("newImage", this.state.fusion.func);
      window.dispatchEvent(new CustomEvent("closeFuseMenu"));
      const { CT, PT, ctLayerId, petLayerId } = this.state.fusion;
      const elements = cornerstone.getEnabledElements();
      const ctElement = elements[CT]?.element;
      const petElement = elements[PT]?.element;
      try { 
        cornerstone.setActiveLayer(ctElement, ctLayerId);
        cornerstone.purgeLayers(ctElement);
      } catch (err) {
        console.error(err);
      }
      this.removeSynchronizers();
      // cornerstone.removeLayer(ctElement, ctLayerId);
      this.teleportAnnotations(true, ctElement, petElement);
      this.getFuseUnfuseState(false, CT, PT);
      
      toast.info("Deactivating fusion!", {
        position: "top-right",
        autoClose: 5000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
      });
      
      return 1;
    }
    return 0;
  }

  getFuseUnfuseState = (fused, CT, PT, ctLayerId, petLayerId, synchronizers, func) => {
    if (fused) 
      this.setState({ fusion: { CT, PT, ctLayerId, petLayerId, synchronizers, func }});
    else 
      this.setState({ fusion: false });
    this.setActive(PT);
  }

  setSubComponentHeights = (e) => {
    try {
      if (e && e.detail) var { isMaximize } = e.detail;
      let navbar = document.getElementsByClassName("navbar");
      navbar = navbar && navbar[0] ? navbar[0].clientHeight : 0;
      let toolbarHeight =
        document.getElementsByClassName("toolbar")[0].clientHeight;
      const windowInner = window.innerHeight;
      const containerHeight = windowInner - toolbarHeight - navbar - 10;
      this.setState({ containerHeight });
      if (!isMaximize) this.getViewports(containerHeight);
    } catch (err) {
      console.error(err);
    }
  };

  deleteAimHandler = (event) => {
    const { showAimEditor, selectedAim, dirty } = this.state;
    const { aim, openSerie } = event.detail;
    if (showAimEditor) {
      if (aim.id === selectedAim.aimId)
        //if aim to be deleted is being edited
        this.closeAimEditor(false);
      else if (dirty) {
        alert(
          "You should first close the aim editor before deleting another aim!"
        );
        return;
      }
    }
    const answer = window.confirm(
      `Are you sure you want to delete aim named: ${aim.json.name.value}? This operation can NOT be undone!`
    );
    if (!answer) return 0;
    this.deleteAim(aim.id, openSerie);
  };

  editAimHandler = (event) => {
    const { aimID, seriesUID } = event.detail;
    const { aimList, activePort } = this.props;
    const { showAimEditor, selectedAim } = this.state;


    if (aimList[seriesUID][aimID]) {
      if (!aimList[seriesUID][aimID].isDisplayed) {
        alert(
          "Before editing, you should make the aim visible by clicking the eye icon or selecting the Show Markups checkbox."
        );
        return;
      }
      const aimJson = aimList[seriesUID][aimID].json;
      const markupTypes = this.getMarkupTypesForAim(aimID);
      aimJson["markupType"] = markupTypes ? [...markupTypes] : undefined;
      aimJson["aimId"] = aimID;

      // check if is already editing an aim
      if (showAimEditor && selectedAim !== aimJson) {
        // temporal fix for aimEiditor form fields not setting dirty flag
        alert(
          "You should close the Aim Editor before starting to edit this aim."
        );
        return;
        let message = this.prepWarningMessage(
          selectedAim.name.value,
          aimJson.name.value
        );
        const shouldContinue = this.closeAimEditor(true, message);
        if (!shouldContinue) return;
      }

      // if we are clciking on an markup and it's aim has segmentation, set the activeLabelMapIndex accordingly
      const element = this.getActiveElement();
      if (this.hasSegmentation(aimJson)) {
        this.setState({ hasSegmentation: true });
        const { labelMaps } = this.state.seriesLabelMaps[activePort];
        const labelMapIndexOfAim = labelMaps[aimID];
        this.setActiveLabelMapIndex(labelMapIndexOfAim, element);
      }

      //The following dispatched is a wrongly named method. it's dispatched to set the selected
      //AimId in the store!!!!!
      this.props.dispatch(jumpToAim(seriesUID, aimID, activePort));

      this.setState({ showAimEditor: true, selectedAim: aimJson }, () => {
        setMarkupsOfAimActive(aimID); //set the selected markups color to yellow
        this.refreshAllViewports();
      });
    }
  };

  checkSegmentation = (aimID) => {
    const { activePort, seriesAddition } = this.props;
    const aimArr = seriesAddition[activePort] && seriesAddition[activePort].frameData && seriesAddition[activePort].frameData[aimID];
    const imageID = aimArr && Array.isArray(aimArr) && aimArr.length > 0 ? 
        seriesAddition[activePort].frameData[aimID][0] : null;
    const aims = imageID ? seriesAddition[activePort].imageAnnotations[imageID] : null;
    let isSegmentation = false;
    if (aims) {
      for (let i = 0; i < aims.length; i++) {
        if (aims[i].aimUid === aimID && aims[i].markupType === 'DicomSegmentationEntity') {
          isSegmentation = true;
          break;
        }
      }
    } 
    return isSegmentation;
  }

  toggleAnnotations = (event, fm) => {
    const { aimID, isVisible } = event.detail;
    const { activePort } = this.props;
    const { element } = cornerstone.getEnabledElements()[activePort];
    const elements = cornerstone.getEnabledElements();
    this.setState({ isVisible })
    if ( aimID ) {
      let isSegmentation = aimID ? this.checkSegmentation(aimID) : true;
      if (isSegmentation) this.setVisibilityOfSegmentations(aimID, element, isVisible);
      this.setVisibilityOfShapes(isVisible, aimID, this.props.series[activePort].seriesUID);
      cornerstone.updateImage(element);
    } else {
      elements.forEach((el, i)=> {
        this.setVisibilityOfSegmentations(aimID, element, isVisible);
        this.setVisibilityOfShapes(isVisible, aimID, this.props.series[i].seriesUID);
        cornerstone.updateImage(el.element);
      });
    }
  };

  updateWL = (event) => {
    const { ww, wc } = event.detail;
    let wwwc = sessionStorage.getItem("wwwc");

    const max = parseInt(maxPort);
    wwwc = wwwc ? JSON.parse(wwwc) : new Array(max);
    wwwc[this.props.activePort] = { ww, wc };

    sessionStorage.setItem("wwwc", JSON.stringify(wwwc));
  };

  updateImageStatus = (event) => {
    const { type, value, tool } = event.detail;
    // const { ww, wc } = event.detail;
    // do not update session for pet in fusion
    if (this.state.fusion && tool === 'wwwc' && this.props.activePort === this.state.fusion.CT) return;
    let imgStatus = sessionStorage.getItem("imgStatus");
    const max = parseInt(maxPort);
    imgStatus = imgStatus ? JSON.parse(imgStatus) : new Array(max);
    let obj = imgStatus[this.props.activePort];
    obj = obj && typeof obj === "object" ? obj : {};
    obj[type] = value;
    imgStatus[this.props.activePort] = obj;
    sessionStorage.setItem("imgStatus", JSON.stringify(imgStatus));
  };


  updateImageLayer = (event) => {
    const { tool } = event.detail;
    try { 
      if (this.state.fusion) {
        const { CT, PT, petLayerId, ctLayerId } = this.state.fusion;
        const elements = cornerstone.getEnabledElements();
        const petElement = elements[PT]?.element;
        const ctElement = elements[CT]?.element;
        if (tool === 'wwwc' && this.state.fusion.tool !== 'wwwc' ) {
          cornerstone.setActiveLayer(ctElement, petLayerId);
          this.setState( {fusion: {...this.state.fusion, tool}} );
        }
        if (tool === 'preset' && this.state.fusion.tool !== 'preset') {
          cornerstone.setActiveLayer(ctElement, ctLayerId);
          this.setState( {fusion: {...this.state.fusion, tool}} );
        }
        cornerstone.updateImage(ctElement);
      }
    } catch (err) {
      console.error(err);
    }
  };


  // Traverse all shapes and set visibility, if aimID is passed only sets aim's shapes
  setVisibilityOfShapes = (visibility, aimID, seriesUID) => {
    const { activePort } = this.props;
    const series = seriesUID ? seriesUID : this.props.series[activePort].seriesUID;
    const shapesOfSerie = this.getShapesOfSerie(series);
    shapesOfSerie.forEach((shape) => {
      if (aimID && shape.aimId === aimID) shape.visible = visibility;
      else if (!aimID) {
        shape.visible = visibility;
      }
    });
  };

  getShapesOfSerie = (seriesUID) => {
    const { aimList } = this.props;
    const seriesAims = aimList[seriesUID];
    const toolState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    const shapes = [];
    Object.values(toolState).forEach((imageState) => {
      Object.values(imageState).forEach((tools) => {
        Object.values(tools).forEach((tool) => {
          tool.forEach((shape) => {
            if (
              typeof shape.aimId === "undefined" ||
              typeof seriesAims[shape.aimId] !== "undefined"
            )
              shapes.push(shape);
          });
        });
      });
    });
    return shapes;
  };

  setVisibilityOfSegmentations = (aimID, element, setVisibilityTo) => {
    const { series, activePort, aimSegLabelMaps } = this.props;
    const { seriesUID } = series[activePort];
    const { setters, getters } = cornerstoneTools.getModule("segmentation");
    if (aimID) {
      const labelMapIndex = aimSegLabelMaps[aimID];
      setters.toggleSegmentVisibility(element, 1, labelMapIndex);
      const visibility = getters.isSegmentVisible(element, 1, labelMapIndex);
      if (visibility === setVisibilityTo) return;
    } else {
      const seriesLabelMapIndexes = this.getLabelMapsOfSerie(seriesUID);
      seriesLabelMapIndexes.forEach((labelMapIndex) => {
        const visibility = getters.isSegmentVisible(element, 1, labelMapIndex);
        if (visibility === setVisibilityTo) return;
        setters.toggleSegmentVisibility(element, 1, labelMapIndex);
      });
    }
  };

  getLabelMapsOfSerie = (seriesUID) => {
    const segAims = this.getSegmentationAimsOfSerie(seriesUID);
    const { aimSegLabelMaps } = this.props;
    return segAims.map((aimId) => {
      if (typeof aimSegLabelMaps[aimId] !== "undefined")
        return aimSegLabelMaps[aimId];
    });
  };

  getSegmentationAimsOfSerie = (seriesUID) => {
    const { aimList } = this.props;
    const seriesAims = aimList[seriesUID] || {};
    const segAims = [];
    Object.entries(seriesAims).forEach(([key, value]) => {
      if (value.json && value.json.segmentationEntityCollection) {
        segAims.push(key);
      }
    });
    return segAims;
  };

  mergeMaps = (keys) => {
    const { dataIndexMap } = this.state;
    const reversedMap = {}
    const reversedKeys = {};

    for (let key in dataIndexMap ) 
      reversedMap[dataIndexMap[key]] = key
    
    for (let key in keys ) 
      reversedKeys[keys[key]] = key;

    for (let key in reversedKeys) 
      if (reversedKeys[key]) reversedMap[key] =  reversedKeys[key]; 

    const mergedArr = Object.entries(reversedMap).map(([key, value]) => [value, key]);
    const mergedMap = Object.fromEntries(mergedArr);  

    return mergedMap;
  }

  getData(multiFrameIndexData, frameNo, fm, force) { // 
    console.log(" before getData fm ^^", fm, multiFrameIndexData, frameNo);
    this.clearAllMarkups(); //we are already clearing in it renderAims do we need to here?
    try {
      const { series, activePort, aimList, seriesAddition } = this.props;
      const { dataIndexMap, data } = this.state;
      var promises = [];
      const indexKeys = {};
      const newData = new Array(series.length);
      const indexOrder = [];
      let multiFrameIndex = multiFrameIndexData ? parseInt(multiFrameIndexData.split('-')[0]) : null;
      const multiFramePort = multiFrameIndexData ? parseInt(multiFrameIndexData.split('-')[1]) : null;
      let fmNo = 0;
      // if multiFramePort is i use the argument mfData else use stored data
      for (let i = 0; i < series.length; i++) {        
        const isMFPort = multiFramePort === i; 
        const storedMFIndex = seriesAddition[i].multiFrameIndex;
        const mfIndexFinal = isMFPort ? multiFrameIndex : storedMFIndex;
        const isLegitMFIndex = typeof mfIndexFinal === 'number' && !isNaN(mfIndexFinal);
        
        if (activePort === i && frameNo) fmNo = frameNo;
        // if (series[i].imageID && !frameNo && seriesAddition[i].hasMultiframe) { 
        if (series[i].imageID && !frameNo && seriesAddition[i].hasMultiframe)
          fmNo = parseInt(series[i].imageID.split('/frames/')[1]) - 1;
        if (!series[i].imageID && (typeof frameNo !== 'number' && !isNaN(frameNo))) {
          if (series[i].aimID && seriesAddition[i].frameData) {
            const imgIDArr = seriesAddition[i].frameData[series[i].aimID];
            if (imgIDArr && imgIDArr.length > 0) {
              const imagID = imgIDArr[0];
              fmNo = parseInt(imagID.split('/frames/')[1]) - 1;
            }
          } 
        }

        const { projectID, patientID, studyUID, seriesUID } = series[i];
        let indexKey = `${projectID}-${patientID}-${studyUID}-${seriesUID}`;
        // if (mfIndexFinal && isMFPort && !isNaN(mfIndexFinal)) {
        if (isLegitMFIndex) {
          indexKey = `${indexKey}-${mfIndexFinal}`
        } else if (seriesAddition[i].hasMultiframe) {
          // Several multiframe series can share one seriesUID (distinguished by
          // multiFrameIndex). When a viewport has no resolved index yet, keying by
          // seriesUID alone makes two such viewports collide in dataIndexMap and
          // collapse onto the same (first/still) stack. Keep them distinct by port.
          indexKey = `${indexKey}-p${i}`
        }

        const cachedIdx = parseInt(dataIndexMap[indexKey]);
        const dataExistsInState = cachedIdx >= 0 && cachedIdx < this.state.data.length && !!this.state.data[cachedIdx];

        if (!dataExistsInState || force) {
            const promise = this.getImageStack(
              series[i],
              i,
              mfIndexFinal,
              fmNo,
              `${fm}`
            );
            promises.push(promise);
            indexKeys[indexKey] = i;
            indexOrder.push(i);
        } else {
          const index = parseInt(dataIndexMap[indexKey]);
          newData[i] = { ...this.state.data[index] };
        }
        fmNo = 0;
      }

      if (promises.length > 0) {
        Promise.all(promises).then((res) => {
          const key =
          multiFrameIndex && (frameNo || frameNo === 0) && series[activePort].aimID
          ? `${series[activePort].aimID}`
          : null;
          res.forEach((el, inx) => {
             newData[indexOrder[inx]] = el;
          });

          if (key && key !== this.state.multiFrameAimJumped) {
            this.setState({ data: newData, multiFrameAimJumped: key });
          } else {
            this.setState({ data: newData });
          }
          
          const mergedMaps = this.mergeMaps(indexKeys);
          this.setState(
            {
              isLoading: false,
              dataIndexMap: mergedMaps,
            },
            () => {
              this.jumpToAims();
              this.renderAims();
            }
          );
          // if teaching and aim is a study aim
            const { seriesUID, aimID, projectID, patientID, studyUID } = series[activePort];
            const isStudyAim = series[activePort].aimID && aimList[seriesUID] && aimList[seriesUID][aimID] && aimList[seriesUID][aimID].type === 'study';
  
            if (mode === 'teaching' && isStudyAim) {
              getSeries(projectID, patientID, studyUID, false, 'if teaching and aim is a study aim').then((res) => {
                this.props.dispatch(setSeriesData(projectID, patientID, studyUID, res.data, true));
              }).catch(err => console.error(err));
            }
        });
      } else {
        for (let i = 0; i < newData.length; i++) 
          if (!newData[i]) newData[i] = this.state.data[i];

        this.setState(
          {
            isLoading: false,
            data: newData
          },
          () => {
            this.jumpToAims();
            this.renderAims();
          }
        );
      }

    } catch (error) {
      console.error(error);
    }
  }

  // Remove this function to disable openning aim editor by default
  // once user clecked on an aim

  // shouldOpenAimEditor = (notShowAimEditor = false) => {
  //   const { series } = this.props;
  //   series.forEach(({ aimID, seriesUID }) => {
  //     if (aimID && !notShowAimEditor) {
  //       this.openAimEditor(aimID, seriesUID);}
  //   });
  // };

  clearAllMarkups = () => {
    // clear the toolState they will be rendered again on next load
    cornerstoneTools.globalImageIdSpecificToolStateManager.restoreToolState({});
    cornerstoneTools.store.modules.freehand3D.state.seriesCollection = [];
    // clear the segmentation data as well
    cornerstoneTools.store.modules.segmentation.state.series = {};
  };

  renderAims = (notShowAimEditor = false) => {
    const { seriesAddition } = this.props;
    this.setState({
      activeLabelMapIndex: 0,
      prospectiveLabelMapIndex: 0,
      // aimEdited: false
    });
    // markups will be rendered so clear all previously renders
    this.clearAllMarkups();
    const uids = {};
    seriesAddition.forEach((serie, serieIndex) => {
      // Remove this part to disable openning aim editor by default
      // once user clecked on an aim

      // if (serie.aimID && !notShowAimEditor) {
      //   const { aimID, seriesUID } = serie;
      // this.openAimEditor(aimID, seriesUID);
      // }

      if (serie.imageAnnotations && !uids[serie.seriesUID]) {
        this.parseAims(
          serie.imageAnnotations,
          serie.seriesUID,
          serie.studyUID,
          serieIndex,
          serie
        );
      }
      uids[serie.seriesUID] = true;
    });

    this.refreshAllViewports();
  };

  formMultiframeImgData = (arr) => {
    const { series, activePort } = this.props;
    // create the same data shape for studySeries
    // update the reducer with the new data
    const studySeries = arr.reduce((all, item) => {
      let seriesDescription, examType, numberOfImages, numberOfAnnotations, seriesNo, significanceOrder;
      if (series[activePort]) {
        ({ seriesDescription, examType, numberOfImages, numberOfAnnotations, seriesNo, significanceOrder } = series[activePort]);
      }
      const obj = {
        projectID: item[0].projectID,
        patientID: item[0].patientID,
        studyUID: item[0].studyUID,
        seriesUID: item[0].seriesUID,
        seriesDescription: seriesDescription,
        examType: examType,
        numberOfImages: numberOfImages,
        numberOfAnnotations: numberOfAnnotations,
        seriesNo: seriesNo,
        significanceOrder: significanceOrder,
        multiFrameImage: item[0].multiFrameImage,
        numberOfFrames: item[0].numberOfFrames,
      };
      all.push(obj);
      return all;
    }, []);
    const result = { [series[activePort].studyUID]: studySeries };
  };

  async getImages(serie, i) {
    const { data: urls } = await getImageIds(serie); //get the Wado image ids for this series
    if (urls.length > 1) {
      this.formMultiframeImgData(urls);
    }
    const firstSeriesIndex = this.findFirstSeriesIndex(urls);
    if (urls[firstSeriesIndex] && urls[firstSeriesIndex].length > 0) {
      const arr = urls[firstSeriesIndex][0].lossyImage.split("/");
      this.props.dispatch(updateSubpath(arr[1], i));
    }
    return urls;
  }

  prepUrl = (url) => {
    return `wadors:http://localhost:8090/pacs/studies/${url.studyUID}/series/${url.seriesUID}/instances/${url.imageUID}`;
  };

  getImageFrameURI = (metadataURI, metadata) => {
    // Use the BulkDataURI if present int the metadata
    if (metadata["7FE00010"] && metadata["7FE00010"].BulkDataURI) {
      console.log("donuyom", metadata["7FE00010"].BulkDataURI);
      return metadata["7FE00010"].BulkDataURI;
    }

    // fall back to using frame #1
    return metadataURI + "/frames/1";
  };

  getImageStack = async (serie, index, multiFrameIndex, frameNo, fm) => {
    const wadoUrl = sessionStorage.getItem("wadoUrl");
    if (wadoUrl.includes("wadors"))
      return this.getImageStackWithWadors(
        serie,
        index,
        multiFrameIndex,
        frameNo
      );
    else return this.getImageStackWithWadouri(serie, index);
  };

  findFirstSeriesIndex = (imageUrls) => {
    let firstSeriesIndex = 0;
    let urlsLen = imageUrls.length;
    for (let i = 0; i < urlsLen; i++) {
      if (imageUrls[i].length > 0) {
        firstSeriesIndex = i;
        break;
      }
    }
    return firstSeriesIndex;
  };

  getImageStackWithWadors = async (serie, index, multiFrameIndex, frameNo) => {
    let stack = {};
    let newImageIds = {};
    let cornerstoneImageIds = [];
    let seriesMetadata = [];
    let seriesMetadataMap = {};
    let imgID = null;
    const multiframeSeriesData = {};
    let metadata2D = [];
    const multiFrameMap = {};
    this.setState({ isLoading: true });
    const imageUrls = await this.getImages(serie, index);
    if (imageUrls.length > 1) {
      for (let i = 0; i < imageUrls.length; i++) {
        if (imageUrls[i] && Array.isArray(imageUrls[i]) && imageUrls[i][0].multiFrameImage) {
          multiFrameMap[imageUrls[i][0].imageUID] = i;
          multiframeSeriesData[`${imageUrls[i][0].seriesUID}_${i}`] = { ...imageUrls[i][0], multiFrameIndex: i};
        } else {
          if (!multiFrameMap[imageUrls[i][0].seriesUID]) multiFrameMap[imageUrls[i][0].seriesUID] = true;
          imageUrls[i].forEach(el => {
            multiFrameMap[el.imageUID] = true;
          })
        }
      }
      const { seriesAddition, activePort, templates } = this.props;
      const { projectID, aimID, template } = seriesAddition[activePort];

      // template is saved in openSeriesAddition if user select image aim from search
      // for teaching files template is not saved in the store/openSeriesAddition
      const tempInfo = templates[template];
      const templateType = tempInfo ? tempInfo.TemplateContainer.Template[0].templateType : null;
      // const { templateType } = tempInfo.TemplateContainer.Template[0];
      if (aimID && !multiFrameIndex && templateType === 'Image') {
        const { data: aimData } = await getAnnotation(projectID, aimID);
        const imgAnn = aimData.ImageAnnotationCollection.imageAnnotations.ImageAnnotation;
        imgID = imgAnn && imgAnn[0] && imgAnn[0].markupEntityCollection ? imgAnn[0].markupEntityCollection.MarkupEntity[0].imageReferenceUid.root : null;
      }
    }

    let baseUrl;
    let wadoUrlNoWadors = sessionStorage
      .getItem("wadoUrl")
      .replace("wadors:", "");

    const firstSeriesIndex = multiFrameIndex
      ? multiFrameIndex : imgID && typeof multiFrameMap[imgID] === 'number' ? multiFrameMap[imgID]
      : this.findFirstSeriesIndex(imageUrls);
    
    const urlsExist = imageUrls[firstSeriesIndex] && imageUrls[firstSeriesIndex][0];
    try {
      if (urlsExist) {
        const seriesURL = wadoUrlNoWadors + imageUrls[firstSeriesIndex][0].lossyImage.split("/instances/")[0];
        seriesMetadata = await getMetadata(seriesURL); 
        seriesMetadata = seriesMetadata.data;
        seriesMetadata.forEach(
          (item) => (seriesMetadataMap[item["00080018"].Value[0]] = item)
        );
      }
    } catch (err) {
      console.log("Can not get series metadata");
      console.error(err);
    }

    // get the length of array off arrays
    // divide the metadata array to mirror the image urls’ array

    const imgURLsLen = imageUrls.reduce((all, item) => {
      return all + item.length;
    }, 0);

    const seriesMetadataExists = Array.isArray(seriesMetadata);

    const useSeriesData =
      seriesMetadataExists &&
      seriesMetadata.length > 0 &&
      seriesMetadata.length === imgURLsLen;
    // get the first and the middle image
    const middleIndex = imageUrls[firstSeriesIndex] && imageUrls[firstSeriesIndex][0] && imageUrls[firstSeriesIndex][0].multiFrameImage ? 0 : Math.floor(imgURLsLen / 2);
    let firstImage = null;
    let middleImage = null;

    if (imageUrls[firstSeriesIndex] && imageUrls[firstSeriesIndex][0]) {
      if (!useSeriesData) {
        const result = await getImageMetadata(
          wadoUrlNoWadors + imageUrls[firstSeriesIndex][0].lossyImage
        );
        const data = result.data;
        firstImage = data[0];
        middleImage = data[middleIndex];
      } else {
        firstImage = seriesMetadataMap[imageUrls[firstSeriesIndex][0].imageUID];
        middleImage =
          seriesMetadataMap[imageUrls[firstSeriesIndex][middleIndex].imageUID];
      }
    }

    let referencePosition = null;
    let rowVector = null;
    let columnVector = null;
    let scanAxis = null;

    const distanceDatasetPairs = [];

    // check if it is multiphase mri
    const isMultiPhase =
      !!firstImage &&
      !!middleImage &&
      !!firstImage["00080060"] && firstImage["00080060"].Value[0] === "MR" &&
      (!!firstImage["00189087"] ||
        !!firstImage["00200100"] ||
        !!middleImage["00189087"] ||
        !!middleImage["00200100"]) &&
      !!firstImage["00200013"] &&
      !!middleImage["00200013"] &&
      parseInt(firstImage["00200013"].Value[0]) <
        parseInt(middleImage["00200013"].Value[0]);
    // get position from the first image but orientation from the middle
    const sortByGeo = !isMultiPhase && !!firstImage && !!firstImage["00200032"] && !!middleImage && !!middleImage["00200037"];

    if (sortByGeo) {
      referencePosition = firstImage["00200032"].Value;
      rowVector = middleImage["00200037"].Value.slice(0, 3);
      columnVector = middleImage["00200037"].Value.slice(3, 6);
      scanAxis = dcmjs.normalizers.ImageNormalizer.vec3CrossProduct(
        rowVector,
        columnVector
      );
    }

    const len = imageUrls[firstSeriesIndex] ? imageUrls[firstSeriesIndex].length : 0;
    for (let k = 0; k < len; k++) {
      baseUrl = wadoUrlNoWadors + imageUrls[firstSeriesIndex][k].lossyImage;
      let imgData;
      let distance = null;
      try {
        if (!useSeriesData) {
          const result = await getImageMetadata(baseUrl);
          const data = result.data;
          imgData = data[0];
        } else {
          imgData = seriesMetadataMap[imageUrls[firstSeriesIndex][k].imageUID];
        }
      } catch (err) {
        console.log(" error in getting image metadata");
        console.error(err);
      }



      if (sortByGeo) {
        const position = imgData["00200032"].Value.slice();
        const positionVector = dcmjs.normalizers.ImageNormalizer.vec3Subtract(
          position,
          referencePosition
        );
        distance = dcmjs.normalizers.ImageNormalizer.vec3Dot(
          positionVector,
          scanAxis
        );
      }

      if (imageUrls[firstSeriesIndex][k].multiFrameImage === true) {
        for (
          var i = 0;
          i < imageUrls[firstSeriesIndex][k].numberOfFrames;
          i++
        ) {
          let multiFrameUrl = `wadors:${baseUrl}/frames/${i + 1}`;
          // using distanceDatasetPairs to sort instead of just adding to the array
          if (!sortByGeo) cornerstoneImageIds.push(multiFrameUrl);
          else distanceDatasetPairs.push([distance, multiFrameUrl]);
          newImageIds[multiFrameUrl] = true;
          cornerstoneWADOImageLoader.wadors.metaDataManager.add(
            multiFrameUrl,
            imgData
          );
        }
      } else {
        let singleFrameUrl = `wadors:${baseUrl}/frames/1`;
        // using distanceDatasetPairs to sort instead of just adding to the array
        if (!sortByGeo) cornerstoneImageIds.push(singleFrameUrl);
        else distanceDatasetPairs.push([distance, singleFrameUrl]);
        newImageIds[singleFrameUrl] = false;
        cornerstoneWADOImageLoader.wadors.metaDataManager.add(
          singleFrameUrl,
          imgData
        );
      }
    }

    if (Object.entries(multiFrameMap).length > 0) {
      this.props.dispatch(
        updateGridWithMultiFrameInfo(true, multiFrameIndex, multiFrameMap, multiframeSeriesData, index)
      );
    }
    
    // DELETE_1
    // const { imageIds } = this.state;
    // this.setState({ imageIds: { ...imageIds, ...newImageIds } });

    //to jump to the same image after aim save
    // TODO reorganize the imageIndex assigning logic / if statements

    let imageIndex;
    if (
      this.state.data[index] &&
      this.state.data[index].stack.currentImageIdIndex
    )
      imageIndex = this.state.data[index].stack.currentImageIdIndex;
    else imageIndex = 0;

    if (sortByGeo) {
      distanceDatasetPairs.sort((a, b) => b[0] - a[0]);
      distanceDatasetPairs.forEach((pair) => {
        cornerstoneImageIds.push(pair[1]);
      });
    }


    // if serie is being open from the annotation jump to that image and load the aim editor
    if (multiFrameIndex && frameNo) imageIndex = frameNo;
    else if (serie.aimID)
      imageIndex = this.getImageIndex(
        this.props.seriesAddition[index],
        cornerstoneImageIds,
        serie.aimID
      );
    else if (this.props.series[index] && this.props.series[index].imageID)
      imageIndex = this.getImageIndexFromStore(cornerstoneImageIds, this.props.series[index].imageID)
    stack.currentImageIdIndex = parseInt(imageIndex, 10);
    stack.imageIds = [...cornerstoneImageIds];
    // form split series data
    // store it in state
    if (imageUrls.length > 0) {
      // this.formSplitSeriesData(imageUrls, baseUrl);
    }
    return { stack };
  };

  formSplitSeriesData = (urls, baseUrl) => {
    const imagesObj = {};
    let multiFrameIndex = 1;
    for (let series = 0; series < urls.length; series++) {
      const imagesArr = [];
      const { multiFrameImage, seriesUID } = urls[series][0];
      let id = seriesUID;
      if (multiFrameImage) {
        id = `${id}_${multiFrameIndex}`;
        multiFrameIndex++;
      }
      const len = multiFrameImage
        ? urls[series][0].numberOfFrames
        : urls[series].length;
      for (let image = 0; image < len; image++) {
        if (multiFrameImage)
          imagesArr.push(`wadors:${baseUrl}/frames/${image + 1}`);
        else imagesArr.push(`wadors:${baseUrl}/frames/1`);
      }
      imagesObj[id] = { images: imagesArr };
    }
    this.setState({ multiFrameData: imagesObj });
  };

  getImageStackWithWadouri = async (serie, index) => {
    let stack = {};
    let newImageIds = {};
    let cornerstoneImageIds = [];
    const imageUrls = await this.getImages(serie, index);
    const wadoUrl = sessionStorage.getItem("wadoUrl");
    let baseUrl;
    imageUrls.map((url) => {
      baseUrl = wadoUrl + url.lossyImage;
      if (url.multiFrameImage === true) {
        for (var i = 0; i < url.numberOfFrames; i++) {
          let multiFrameUrl = baseUrl + "&frame=" + i;
          cornerstoneImageIds.push(multiFrameUrl);
          newImageIds[multiFrameUrl] = true;
        }
      } else {
        let singleFrameUrl = baseUrl;
        cornerstoneImageIds.push(singleFrameUrl);
        newImageIds[singleFrameUrl] = false;
      }
    });

    // DELETE_2
    // const { imageIds } = this.state;
    // this.setState({ imageIds: { ...imageIds, ...newImageIds } });

    //to jump to the same image after aim save
    let imageIndex;
    if (
      this.state.data[index] &&
      this.state.data[index].stack.currentImageIdIndex
    )
      imageIndex = this.state.data[index].stack.currentImageIdIndex;
    else imageIndex = 0;

    // if serie is being open from the annotation jump to that image and load the aim editor
    if (serie.aimID) {
      imageIndex = this.getImageIndex(
        this.props.seriesAddition[index],
        cornerstoneImageIds
      );
    }

    stack.currentImageIdIndex = parseInt(imageIndex, 10);
    stack.imageIds = [...cornerstoneImageIds];

    return { stack };
  };

  openAimEditor = (aimID, seriesUID) => {
    try {
      const { aimList } = this.props;
      if (Object.entries(aimList).length !== 0) {
        const aimJson = aimList[seriesUID][aimID].json;
        aimJson.aimID = aimID;
        const markupTypes = this.getMarkupTypesForAim(aimID);
        if (markupTypes) aimJson["markupType"] = [...markupTypes];
        aimJson["aimId"] = aimID;
        if (this.hasSegmentation(aimJson)) {
          this.setState({ hasSegmentation: true });
          // this.setSerieActiveLabelMap(aimID);
        }
        if (this.state.showAimEditor && this.state.selectedAim !== aimJson) {
          this.setState({ showAimEditor: false });
        }
        this.setState({ showAimEditor: true, selectedAim: aimJson });
        if (markupTypes) setMarkupsOfAimActive(aimID); //set the selected markups color to yellow
        this.refreshAllViewports();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // setActiveLabelMapOfAim = (aimJson, element) => {
  //   // Means aim has segmentation alreay, find its segment index and set to edit it
  //   const { aimID } = aimJson;
  //   const labelMapOfAim = this.state.aimLabelMaps[aimID];
  //   this.setActiveLabelMapIndex(labelMapOfAim, element);
  // };

  setActiveLabelMapIndex = (index) => {
    const { setters } = cornerstoneTools.getModule("segmentation");
    const element = this.getActiveElement();
    setters.activeLabelmapIndex(element, index);
  };

  // If called w/o parameter returns the activeElement, else returns the indexed element
  getActiveElement = (index) => {
    let activePort;
    if (typeof index !== "undefined") activePort = index;
    else ({ activePort } = this.props);
    const { element } = cornerstone.getEnabledElements()[activePort] || {};
    return element;
  };

  hasSegmentation = (aimJson) => {
    const { markupType } = aimJson;
    if (Array.isArray(markupType) && markupType.length)
      return markupType.some(this.isDicomSegEntity);
  };

  isDicomSegEntity = (markupType) => {
    return markupType === "DicomSegmentationEntity";
  };

  getImageIndexFromStore = (cornerstoneImageIds, imgID) => {
    let index = 0;
    for (let i = 0; i < cornerstoneImageIds.length; i++) {
      if (cornerstoneImageIds[i].includes(imgID)) {
        index = i;
        break;
      }
    }
    return index;
  }

  // Returns the image index of the aim of the serie or the passed aim if aimID is passed
  getImageIndex = (serie, cornerstoneImageIds, aimID = "") => {
    if (aimID === "") aimID = serie.aimID;
    const { imageAnnotations, studyUID, seriesUID } = serie;
    if (imageAnnotations) {
      for (let [key, values] of Object.entries(imageAnnotations)) {
        for (let value of values) {
          if (value.aimUid === aimID) {
            const cornerstoneImageId = getWadoImagePath(
              studyUID,
              seriesUID,
              key,
              this.props.subpath[this.props.activePort]
            );
            const ret = this.getImageIndexFromImageId(
              cornerstoneImageIds,
              cornerstoneImageId
            );
            return ret;
          }
        }
      }
    }
    return 0;
  };

  getImageIndexFromImageId = (cornerstoneImageIds, cornerstoneImageId) => {
    //DELETE_3
    // const { imageIds } = this.state;
    // const wadors = wadoUrl.includes("wadors");

    //DELETE_4
    // if (!imageIds[cornerstoneImageId] && !wadors) {
    //   cornerstoneImageId = cornerstoneImageId.split("&frame")[0];
    // }

    for (let [key, value] of Object.entries(cornerstoneImageIds)) {
      if (value === cornerstoneImageId) {
        return key;
      }
    }
    return 0;
  };

  getViewports = (containerHeight) => {
    const { hiding } = this.state;
    // if a viewport is maximized (hiding=true) than arrange the display as if there is only one serie
    let numSeries = 1;
    if (!hiding) {
      numSeries = this.props.series.length;
    }
    const { width, height } = getVPDimensions(numSeries);
    this.setState({ width, height });
  };

  createRefs() {
    this.state.series.map(() =>
      this.props.dispatch(this.createViewport(React.createRef()))
    );
  }

  createViewport(viewportRef) {
    return {
      type: "CREATE_VIEWPORT",
      payload: viewportRef,
    };
  }

  defaultSelectVP(id) {
    return {
      type: "SELECT_VIEWPORT",
      payload: id,
    };
  }

  hideShow = (current) => {
    const { hiding, containerHeight } = this.state;
    if (this.props.activePort !== current) {
      this.setActive(current);
      return;
    }
    // const element = cornerstone.getEnabledElements()[practivePort];
    const elements = document.getElementsByClassName("viewportContainer");
    if (hiding === false) {
      for (var i = 0; i < elements.length; i++) {
        if (i != current) elements[i].style.display = "none";
      }
      this.setState({ height: containerHeight, width: "100%" });
    } else {
      this.getViewports();
      for (var i = 0; i < elements.length; i++) {
        elements[i].style.display = "inline-block";
      }
    }
    this.setState(
      { hiding: !hiding },
      () =>
        window.dispatchEvent(
          new CustomEvent("resize", { detail: { isMaximize: !hiding } })
        ) //for cornerstone to fit the image
      // window.dispatchEvent(new Event("resizeViewport"))}
    );
  };

  getShapes = () => {
    const { series, activePort } = this.props;
    const aimId = series[activePort].aimID || undefined;
    const toolState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    return getMarkups(toolState, aimId);
  };

  // TODO: Can this be done without checking the tools of interest?
  measurementCompleted = (event, action) => {
    const { toolName, toolType } = event.detail;

    const toolsOfInterest = [
      "Probe",
      "Length",
      "CircleRoi",
      "FreehandRoi3DTool",
      "ArrowAnnotate",
    ];
    if (toolsOfInterest.includes(toolName) || toolType === "Bidirectional") {
      this.setState({ showAimEditor: true });
    }
    this.handleShapes();
    this.setDirtyFlag();
  };

  getActiveSerie = () => {
    const { series, activePort } = this.props;
    return series[activePort];
  };

  getActiveLayerSeries = (aimId, series, aimList) => {
    for (let i = 0; i<series.length; i+=1) {
      if (aimList[series[i].seriesUID][aimId]) {
        return series[i].seriesUID;
      }
    }
  }

  measurementRemoved = (event, uid) => {
    const serie = this.getActiveSerie();
    const { series, aimList } = this.props;
    const { aimId } = event.detail.measurementData;
    const serUID = this.getActiveLayerSeries(aimId, series, aimList);
    if (aimId && this.isLastShapeInAim(aimId) && serUID === uid) {
          const shouldDeleteAim = window.confirm(
            "This is the last markup in Aim. Would yo like to delete the Aim file as well?"
          );
          if (shouldDeleteAim) {
            this.deleteAim(aimId, serie);
            // this.closeAimEditor(false);
            this.setState({
              showAimEditor: false,
              selectedAim: undefined,
              hasSegmentation: false,
              dirty: false,
            });
          }
          return;  
      } else {
        this.handleShapes();
        this.setDirtyFlag();
      }
  };

  deleteAim = (aimId, serie) => {
    const aimJson = this.getAimJson(aimId, serie);
    const { name, comment } = aimJson;
    let isStudyAim = false;
    if (this.getAimType(aimId, serie) === "study") isStudyAim = true;
    const { projectID, patientID, studyUID, seriesUID } = serie;
    const aimRefs = {
      aimID: aimId,
      patientID,
      projectID,
      seriesUID,
      studyUID,
      name,
      comment,
    };
    deleteAnnotation({ aimID: aimId, projectID }).then(() => {
      this.props.dispatch(clearAimId());
      this.props.dispatch(aimDelete({ aimRefs }));
      // Delete the comment down below after tests Sept 2021
      // this.props.dispatch(
      //   updateSingleSerie({
      //     subjectID: patientID,
      //     projectID,
      //     seriesUID,
      //     studyUID,
      //   })
      // );
      if (isStudyAim) {
        const { series } = this.props;
        series.forEach(({ seriesUID, studyUID }) => {
          if (serie.studyUID === studyUID && serie.seriesUID !== seriesUID)
            this.props.dispatch(
              getSingleSerie({ patientID, projectID, seriesUID, studyUID })
            );
        });
      }
      this.props.dispatch(
        getSingleSerie({ patientID, projectID, seriesUID, studyUID })
      );
    }).catch(err => {
      toast.error(err.response.data.message);
    });
  };

  getAimType = (aimId, serie) => {
    const { seriesUID } = serie;
    const { aimList } = this.props;
    return aimList[seriesUID][aimId].type;
  };

  getAimJson = (aimId, serie) => {
    const { seriesUID } = serie;
    const { aimList } = this.props;
    return aimList[seriesUID][aimId].json;
  };

  // returns true if delted shape is the last shape in aim
  isLastShapeInAim = (aimId) => {
    const { series, activePort } = this.props;
    const { seriesUID } = series[activePort];
    const shapesOfSerie = this.getShapesOfSerie(seriesUID);
    if (shapesOfSerie) {
      return shapesOfSerie.find((shape) => shape.aimId === aimId)
        ? false
        : true;
    }
    return true;
  };

  measuremementModified = (event, action) => {
    this.setDirtyFlag();
    // considering fusion, other viewports may need update so refresh all of them
    // TODO: may look at a flag of fusion
    this.refreshAllViewports();
  };

  handleShapes = () => {
    const shapes = this.getShapes();
    window.dispatchEvent(
      new CustomEvent("checkShapes", {
        detail: shapes,
      })
    );
  };

  setDirtyFlag = () => {
    if (!this.state.dirty) this.setState({ dirty: true });
  };

  handleMarkupSelected = (event) => {
    const { aimList, series, activePort } = this.props;
    let { seriesUID } = series[activePort];
    const { aimId, ancestorEvent } = event.detail;
    if (aimList[seriesUID] && aimList[seriesUID][aimId] && !aimList[seriesUID][aimId].isDisplayed) {
      return;
    }
    const { element, data } = ancestorEvent;
    const activeLayer = cornerstone.getActiveLayer(element);
    const isFused = !!activeLayer;
    // it is fused get the correct series UID
    if (isFused) {
      seriesUID = this.getActiveLayerSeries(aimId, series, aimList);
      console.log(`Using series ${seriesUID} as it is fused image`);
    }
    if (!aimList[seriesUID][aimId] ) {
      return;
    } //Eraser might have already delete the aim}

    if (aimList[seriesUID][aimId]) {
      const aimJson = aimList[seriesUID][aimId].json;
      const markupTypes = this.getMarkupTypesForAim(aimId, !!isFused);
      aimJson["markupType"] = [...markupTypes];
      aimJson["aimId"] = aimId;

      // check if is already editing an aim
      if (this.state.showAimEditor && this.state.selectedAim !== aimJson) {
        let message = "";
        if (this.state.selectedAim) {
          message = this.prepWarningMessage(
            this.state.selectedAim.name.value,
            aimJson.name.value
          );
        }
        // event.detail.ancestorEvent.preventDefault();
        const shouldContinue = this.closeAimEditor(true, message);
        if (!shouldContinue) {
          event.preventDefault();
          data.active = false;
          cornerstone.updateImage(element);
          return;
        }
      }

      // if we are clciking on an markup and it's aim has segmentation, set the activeLabelMapIndex accordingly
      if (this.hasSegmentation(aimJson)) {
        this.setState({ hasSegmentation: true });
        const { labelMaps } = this.state.seriesLabelMaps[activePort];
        const labelMapIndexOfAim = labelMaps[aimId];
        this.setActiveLabelMapIndex(
          labelMapIndexOfAim,
          this.getActiveElement()
        );
      }

      setMarkupsOfAimActive(aimId); //set the selected markups color to yellow
      this.refreshAllViewports();

      //The following dispatched is a wrongly named method. it's dispatched to set the selected
      //AimId in the store!!!!!
      this.props.dispatch(jumpToAim(seriesUID, aimId, activePort));

      this.setState({ showAimEditor: true, selectedAim: aimJson });
    }
  };

  prepWarningMessage = (currentAim, destinationAim) => {
    return `You are trying to edit Aim named: ${destinationAim}. All unsaved changes in Aim named: ${currentAim} will be lost!!!`;
  };

  handleMarkupCreated = (event) => {
    const { detail } = event;
    const { hasSegmentation } = this.state;

    if (!hasSegmentation && detail === "brush") {
      this.setState({ hasSegmentation: true });
      this.refreshAllViewports();
    }
    this.setDirtyFlag();
    // this was setting the aimeditor to create aim mode when I start painting with the brush to edit the segmentation.
    // not sure if it can cause any issues
    // this.setState({ showAimEditor: true, selectedAim: undefined });
    this.setState({ showAimEditor: true});
  };

  setActive = async (i) => {
    const { activePort, series } = this.props;
    if (activePort !== i) {
      if (this.state.showAimEditor) {
        // check if the series belongs to the same study
        const oldStudy = series[activePort].studyUID;
        const newStudy = series[i].studyUID;
        if (this.state.templateType !== "Study" || oldStudy !== newStudy) {
          if (!this.closeAimEditor(true)) {
            //means going to another viewport in the middle of creating/editing an aim
            return;
          }
        }
      }
      this.setState({ activePort: i });
      await this.props.dispatch(changeActivePort(i));
      const { imageIds, currentImageIdIndex } = this.state.data[i].stack;
      const imgToParse = imageIds[currentImageIdIndex] || imageIds[0];
      const imageId = this.parseImgeId(imgToParse);
      await this.props.dispatch(updateImageId(imageId));
      this.setSerieActiveLabelMap();
    }
  };

  parseAims = (aimList, seriesUid, studyUid, serieIndex) => {
    const seriesSegmentations = [];
    const wadors = wadoUrl.includes("wadors");
    Object.entries(aimList).forEach(([key, values]) => {
      this.linesToPerpendicular(values); //change the perendicular lines to bidirectional to render by CS
      values.forEach((value) => {
        const { markupType, aimUid } = value;
        if (markupType === "DicomSegmentationEntity") {
          seriesSegmentations.push({
            seriesUid,
            studyUid,
            aimUid,
            serieIndex,
          });
        }
        const color = this.getColorOfMarkup(value.aimUid, seriesUid);
        let imageId = getWadoImagePath(
          studyUid,
          seriesUid,
          key,
          this.props.subpath[this.props.activePort]
        );

        //DELETE_5 wadouri support
        // if (this.state.imageIds && !this.state.imageIds[imageId] && !wadors) {
        //   //image is not multiframe so strip the frame number from the imageId
        //   imageId = imageId.split("&frame=")[0];
        // }
        this.renderMarkup(imageId, value, color, seriesUid);
        if (!this.state.isVisible) this.toggleAnnotations({ detail: { isVisible: this.state.isVisible }});
      });
    });
    // this.refreshAllViewports();

    if (seriesSegmentations.length) {
      this.handleSegmentations(seriesSegmentations);
    }
  };

  linesToPerpendicular = (values) => {
    // Takes two lines on the same image, checks if they belong to same Aima and if they are perpendicular.
    // If so, merges two lines on line1, cnahges the markup type from line to perpendicular
    // And deletes the second line not to be reRendered as line agai
    const lines = values.filter(this.checkIfLine);

    const groupedLines = Object.values(this.groupBy(lines, "aimUid"));
    groupedLines.forEach((lines) => {
      if (lines.length > 1) {
        for (let i = 0; i < lines.length; i++) {
          for (let j = i + 1; j < lines.length; j++) {
            let pair = [lines[i], lines[j]];
            if (this.checkIfPerpendicular(pair) && this.intersects(pair)) {
              // there are multiple lines on the same image that belongs to same aim, a potential perpendicular
              // they are perpendicular, remove them from the values list and render them as perpendicular
              pair[0].markupType = "Bidirectional";
              pair[0].calculations = pair[0].calculations.concat(
                pair[1].calculations
              );
              pair[0].coordinates = pair[0].coordinates.concat(
                pair[1].coordinates
              );

              const index = values.indexOf(pair[1]);
              if (index > -1) {
                values.splice(index, 1);
              }
            }
          }
        }
      }
    });
  };

  checkIfPerpendicular = (lines) => {
    const slope1 = this.getSlopeOfLine(
      lines[0]["coordinates"][0],
      lines[0]["coordinates"][1]
    );
    const slope2 = this.getSlopeOfLine(
      lines[1]["coordinates"][0],
      lines[1]["coordinates"][1]
    );

    if (
      (slope1 === "infinity" && slope2 === 0) ||
      (slope1 === 0 && slope2 === "infinity")
    )
      return true;
    else if (Math.round((slope1 * slope2 * 100) / 100) == -1) return true;
    return false;
  };

  getSlopeOfLine = (p1, p2) => {
    if (p2.x.value - p1.x.value === 0) return "infinity";
    return (p1.y.value - p2.y.value) / (p1.x.value - p2.x.value);
  };

  checkIfLine = (markup) => {
    if (markup) {
      return markup.markupType === "TwoDimensionMultiPoint";
    }
  };

  // returns true iff the line from (a,b)->(c,d) intersects with (p,q)->(r,s)
  intersects = (lines) => {
    const a = lines[0]["coordinates"][0].x.value;
    const b = lines[0]["coordinates"][0].y.value;
    const c = lines[0]["coordinates"][1].x.value;
    const d = lines[0]["coordinates"][1].y.value;
    const p = lines[1]["coordinates"][0].x.value;
    const q = lines[1]["coordinates"][0].y.value;
    const r = lines[1]["coordinates"][1].x.value;
    const s = lines[1]["coordinates"][1].y.value;
    var det, gamma, lambda;

    det = (c - a) * (s - q) - (r - p) * (d - b);
    if (det === 0) {
      return false;
    } else {
      lambda = ((s - q) * (r - a) + (p - r) * (s - b)) / det;
      gamma = ((b - d) * (r - a) + (c - a) * (s - b)) / det;
      return 0 < lambda && lambda < 1 && 0 < gamma && gamma < 1;
    }
  };

  groupBy = (xs, key) => {
    return xs.reduce(function (rv, x) {
      (rv[x[key]] = rv[x[key]] || []).push(x);
      return rv;
    }, {});
  };

  handleSegmentations = (seriesSegmentations) => {
    let segLabelMaps = {};
    let activeLabelMapIndex;
    const { serieIndex } = seriesSegmentations[0];

    try {
      const imageIds = this.state.data[serieIndex] && this.state.data[serieIndex].stack ? this.state.data[serieIndex].stack.imageIds : [];

      var imagePromises = imageIds.map((imageId) => {
        return cornerstone.loadAndCacheImage(imageId);
      });

      Promise.all(imagePromises).then(async () => {
        seriesSegmentations.forEach(
          ({ seriesUid, studyUid, aimUid, serieIndex }, i) => {
            this.getSegmentationData(
              seriesUid,
              studyUid,
              aimUid,
              serieIndex,
              i
            );
            segLabelMaps[aimUid] = i;
          }
        );
        // check if we need to put aim in edit mode
        // this might not be necessary
        const aimID = this.showAimEditor && this.props.series[serieIndex] ? this.props.series[serieIndex].aimID : null;
        const { seriesLabelMaps } = this.state;
        // If an aim is selected and it has segmentatio set the activeLabelMap of serie as selected
        // aim's labelMap. Else set it as the next available labelMap to brush new segs

        if (aimID && typeof segLabelMaps[aimID] !== "undefined")
          activeLabelMapIndex = segLabelMaps[aimID];
        else {
          activeLabelMapIndex = seriesSegmentations.length;
        }

        await this.setState({
          seriesLabelMaps: {
            ...seriesLabelMaps,
            [serieIndex]: {
              labelMaps: { ...segLabelMaps },
              activeLabelMapIndex,
            },
          },
        });
        this.setSerieActiveLabelMap(aimID);
      });
    } catch (error) {
      console.error(error);
    }
  };

  setSerieActiveLabelMap = (aimId) => {
    const { series, activePort } = this.props;
    const { seriesLabelMaps } = this.state;
    if (!seriesLabelMaps[activePort]) {
      return;
    } //The default activeLabelMap will be 0 automatically

    // const { imageIds } = this.state.data[activePort].stack;
    const imageIds = this.state.data[activePort] && this.state.data[activePort].stack ? this.state.data[activePort].stack.imageIds : [];

    var imagePromises = imageIds.map((imageId) => {
      return cornerstone.loadAndCacheImage(imageId);
    });
    Promise.all(imagePromises).then(() => {
      let newLabelMapIndex;
      // We do not put segmentation in edit mode if show aim editor is false
      if (!aimId && this.state.showAimEditor) {
        const { aimID } = series[activePort];
        aimId = aimID;
      }

      const { labelMaps, activeLabelMapIndex } = seriesLabelMaps[activePort];
      if (aimId && typeof labelMaps[aimId] !== "undefined")
        newLabelMapIndex = labelMaps[aimId];
      else newLabelMapIndex = activeLabelMapIndex;

      // // If an aim is selected set its label map for editing
      // if (seriesLabelMaps && seriesLabelMaps[activePort])
      //   newLabelMapIndex = seriesLabelMaps[activePort].activeLabelMapIndex;
      // else if (aimId && typeof labelMaps[aimId] !== "undefined") {
      //   console.log("State buradaaa", this.state);
      //   const { labelMaps } = seriesLabelMaps[activePort];
      //   newLabelMapIndex = labelMaps[aimId];
      //   console.log("aim ", aimId, "lmi", newLabelMapIndex);
      // } else newLabelMapIndex = 0;

      this.setActiveLabelMapIndex(newLabelMapIndex, this.getActiveElement());
    });
  };

  getSegmentationData = (
    seriesUID,
    studyUID,
    aimId,
    serieIndex,
    labelMapIndex
  ) => {
    const { aimList } = this.props;

    const aimExists = aimList[seriesUID] && aimList[seriesUID][aimId];
    if (aimExists) {
      const segmentationEntity = aimList[seriesUID] &&
        aimList[seriesUID][aimId].json.segmentationEntityCollection
          .SegmentationEntity[0];

      const { seriesInstanceUid, sopInstanceUid } = segmentationEntity;

      const pathVariables = { studyUID, seriesUID: seriesInstanceUid.root };

      getSegmentation(pathVariables, sopInstanceUid.root).then(({ data }) => {
        this.jumpToAims();
        this.renderSegmentation(data, aimId, serieIndex, labelMapIndex);
      }); 
    }
  };

  clearFrameNumber = (arrayBuffer) => {
    const dicomData = dcmjs.data.DicomMessage.readFile(arrayBuffer);
    const dataset = dcmjs.data.DicomMetaDictionary.naturalizeDataset(
      dicomData.dict
    );

    const sourceImageSequence =
      dataset?.SharedFunctionalGroupsSequence?.DerivationImageSequence
        ?.SourceImageSequence;
    if (sourceImageSequence) {
      sourceImageSequence.forEach((sourceImage) => {
        delete sourceImage.ReferencesFrameNumber;
      });
    }
  };

  renderSegmentation = (arrayBuffer, aimId, serieIndex, labelMapIndex) => {
    this.clearFrameNumber(arrayBuffer);

    // const { labelMaps } = this.state.seriesLabelMaps[serieIndex];
    // const labelMapIndex = labelMaps[aimId];

    // const { imageIds } = this.state.data[serieIndex].stack;
    const imageIds = this.state.data[serieIndex] && this.state.data[serieIndex].stack ? this.state.data[serieIndex].stack.imageIds : [];

    try {
      // var imagePromises = imageIds.map((imageId) => {
      //   return cornerstone.loadAndCacheImage(imageId);
      // });

      // Promise.all(imagePromises).then(() => {
      // const stackToolState = cornerstoneTools.getToolState(element, "stack");
      // const imageIds = stackToolState.data[0].imageIds;
      const provider = wadoUrl.includes("wadors")
        ? cornerstoneWADOImageLoader.wadors.metaDataManager
        : cornerstone.metaData;
      if (imageIds.length > 0) {
        const {
          labelmapBufferArray,
          segMetadata,
          segmentsOnFrame,
          segmentsOnFrameArray,
        } = dcmjs.adapters.Cornerstone.Segmentation.generateToolState(
          imageIds,
          arrayBuffer,
          provider
        );

        const { setters, getters } = cornerstoneTools.getModule("segmentation");

        // send in the ArrayBuffer itself
        // generateToolStatereturns an array of array buffers with version 4, but labelmap3DByFirstImageId wants just one arraybuffer
        setters.labelmap3DByFirstImageId(
          imageIds[0],
          labelmapBufferArray[0],
          labelMapIndex,
          segMetadata.data,
          imageIds.length,
          segmentsOnFrame
        );
        // console.log(
        //   "I have rendered ",
        //   aimId,
        //   "with labelMapIndex :",
        //   activeLabelMapIndex
        // );

        const { element } = cornerstone.getEnabledElements()[serieIndex];
        cornerstone.updateImage(element);
        // const length = Object.entries(labelMaps).length;
        // setters.activeLabelmapIndex(element, length);
        // if (this.state.selectedAim) {
        //   //if an aim is selected find its label map index, 0 if no segmentation in aim
        //   //an aim is being edited don't set the label map index because aim's segs should be brushed
        //   this.setActiveLabelMapOfAim(this.state.selectedAim, element);
        // } else {
        //   this.setActiveLabelMapIndex(
        //     this.state.activeLabelMapIndex + 1,
        //     element
        //   );
        // }

        // console.log(
        //   "New activeLabelMap Index is ",
        //   getters.activeLabelmapIndex(element)
        // );

        this.props.dispatch(setSegLabelMapIndex(aimId, labelMapIndex));

        // this.refreshAllViewports();
        // });
      }
    } catch (error) {
      console.error(error);
    }
  };

  refreshAllViewports = () => {
    const elements = cornerstone.getEnabledElements();
    if (elements) {
      elements.map(({ element }) => {
        try {
          cornerstone.updateImage(element); //update the image to show newly loaded segmentations}
        } catch (error) {
          // console.error("Error:", error);
        }
      });
    }

    if (this.state.hiding) {
      const vpElements = document.getElementsByClassName("viewportContainer");
      for (var i = 0; i < vpElements.length; i++)
        if (i !== this.props.activePort) vpElements[i].style.display = "none";
    }
    // if (this.state.aimEdited) this.setState({ aimEdited: false })
  };

  getColorOfMarkup = (aimUid, seriesUid) => {
    try {
      const series = this.props.aimList[seriesUid];
      return series ? series[aimUid]?.color.button.background : null;
    } catch (error) {
      console.error(error);
    }
  };

  renderMarkup = (imageId, markup, color, seriesUid, studyUid) => {
    const type = markup.markupType;
    switch (type) {
      case "TwoDimensionPolyline":
        this.renderPolygon(imageId, markup, color, seriesUid, studyUid);
        break;
      case "TwoDimensionMultiPoint":
        if (markup?.lineStyle?.value === "Arrow") {
          this.renderArrow(imageId, markup, color, seriesUid, studyUid);
          break;
        }
        this.renderLine(imageId, markup, color, seriesUid, studyUid);
        break;
      case "TwoDimensionCircle":
        this.renderCircle(imageId, markup, color, seriesUid, studyUid);
        break;
      case "TwoDimensionPoint":
        this.renderPoint(imageId, markup, color, seriesUid, studyUid);
        break;
      case "Bidirectional":
        this.renderBidirectional(imageId, markup, color, seriesUid, studyUid);
        break;
      default:
        return;
    }
  };

  checkNCreateToolForImage = (toolState, imageId, tool) => {
    if (!toolState.hasOwnProperty(imageId))
      toolState[imageId] = { [tool]: { data: [] } };
    else if (!toolState[imageId].hasOwnProperty(tool))
      toolState[imageId] = { ...toolState[imageId], [tool]: { data: [] } };
  };

  renderBidirectional = (imageId, markup, color, seriesUID) => {
    const data = JSON.parse(JSON.stringify(bidirectional));
    data.color = markup.color ? markup.color : color;
    data.aimId = markup.aimUid;
    data.invalidated = true;
    this.createBidirectionalPoints(data, markup.coordinates);
    const currentState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    this.checkNCreateToolForImage(currentState, imageId, "Bidirectional");
    currentState[imageId]["Bidirectional"].data.push(data);
    cornerstoneTools.globalImageIdSpecificToolStateManager.restoreToolState(
      currentState
    );
    const aimExists = this.props.aimList[seriesUID] && this.props.aimList[seriesUID][data.aimId];
    const visibility = aimExists ? this.props.aimList[seriesUID][data.aimId].isDisplayed : false;
    if (aimExists) this.setVisibilityOfShapes(visibility, data.aimId, seriesUID);
  };

  createBidirectionalPoints = (data, points) => {
    data.handles.start.x = points[0].x.value;
    data.handles.start.y = points[0].y.value;
    data.handles.end.x = points[1].x.value;
    data.handles.end.y = points[1].y.value;
    data.handles.perpendicularStart.x = points[2].x.value;
    data.handles.perpendicularStart.y = points[2].y.value;
    data.handles.perpendicularEnd.x = points[3].x.value;
    data.handles.perpendicularEnd.y = points[3].y.value;
    // need to set the text box coordinates for this too
    data.handles.textBox.x = points[0].x.value;
    data.handles.textBox.y = points[0].y.value;
  };

  renderArrow = (imageId, markup, color, seriesUID) => {
    const data = JSON.parse(JSON.stringify(arrow));
    data.color = markup.color ? markup.color : color;
    data.aimId = markup.aimUid;
    data.invalidated = true;
    this.createLinePoints(data, markup.coordinates);
    const currentState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    this.checkNCreateToolForImage(currentState, imageId, "ArrowAnnotate");
    currentState[imageId]["ArrowAnnotate"].data.push(data);
    cornerstoneTools.globalImageIdSpecificToolStateManager.restoreToolState(
      currentState
    );

    const aimExists = this.props.aimList[seriesUID] && this.props.aimList[seriesUID][data.aimId];
    const visibility = aimExists ? this.props.aimList[seriesUID][data.aimId].isDisplayed : false;
    if (aimExists) this.setVisibilityOfShapes(visibility, data.aimId, seriesUID);
  };

  renderLine = (imageId, markup, color, seriesUID) => {
    const data = JSON.parse(JSON.stringify(line));
    data.color = markup.color ? markup.color : color;
    data.aimId = markup.aimUid;
    data.invalidated = true;
    this.createLinePoints(data, markup.coordinates);
    const currentState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    this.checkNCreateToolForImage(currentState, imageId, "Length");
    currentState[imageId]["Length"].data.push(data);
    cornerstoneTools.globalImageIdSpecificToolStateManager.restoreToolState(
      currentState
    );

    const aimExists = this.props.aimList[seriesUID] && this.props.aimList[seriesUID][data.aimId];
    const visibility = aimExists ? this.props.aimList[seriesUID][data.aimId].isDisplayed : false;
    if (aimExists) this.setVisibilityOfShapes(visibility, data.aimId, seriesUID);
  };

  createLinePoints = (data, points) => {
    data.handles.start.x = points[0].x.value;
    data.handles.start.y = points[0].y.value;
    data.handles.end.x = points[1].x.value;
    data.handles.end.y = points[1].y.value;
  };

  renderPolygon = (imageId, markup, color, seriesUID) => {
    const data = JSON.parse(JSON.stringify(freehand));
    data.color = markup.color ? markup.color : color;
    data.aimId = markup.aimUid;
    data.invalidated = true;
    this.createPolygonPoints(data, markup.coordinates);
    const currentState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    this.checkNCreateToolForImage(currentState, imageId, "FreehandRoi");
    currentState[imageId]["FreehandRoi"].data.push(data);
    cornerstoneTools.globalImageIdSpecificToolStateManager.restoreToolState(
      currentState
    );

    const aimExists = this.props.aimList[seriesUID] && this.props.aimList[seriesUID][data.aimId];
    const visibility = aimExists ? this.props.aimList[seriesUID][data.aimId].isDisplayed : false;
    if (aimExists) this.setVisibilityOfShapes(visibility, data.aimId, seriesUID);
  };

  createPolygonPoints = (data, points) => {
    const freehandPoints = [];
    const modulo = points.length;
    points.forEach((point, index) => {
      const linesIndex = (index + 1) % modulo;
      const freehandPoint = {};
      freehandPoint.x = point.x.value;
      freehandPoint.y = point.y.value;
      freehandPoint.highlight = true;
      freehandPoint.active = true;
      freehandPoint.lines = [
        { x: points[linesIndex].x.value, y: points[linesIndex].y.value },
      ];
      freehandPoints.push(freehandPoint);
    });
    data.handles.points = [...freehandPoints];
  };

  renderPoint = (imageId, markup, color, seriesUID) => {
    const data = JSON.parse(JSON.stringify(probe));
    data.color = markup.color ? markup.color : color;
    data.aimId = markup.aimUid;
    data.handles.end.x = markup.coordinates[0].x.value;
    data.handles.end.y = markup.coordinates[0].y.value;
    const currentState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    this.checkNCreateToolForImage(currentState, imageId, "Probe");
    currentState[imageId]["Probe"].data.push(data);
    cornerstoneTools.globalImageIdSpecificToolStateManager.restoreToolState(
      currentState
    );

    const aimExists = this.props.aimList[seriesUID] && this.props.aimList[seriesUID][data.aimId];
    const visibility = aimExists ? this.props.aimList[seriesUID][data.aimId].isDisplayed : false;
    if (aimExists) this.setVisibilityOfShapes(visibility, data.aimId, seriesUID);
  };

  renderCircle = (imageId, markup, color, seriesUID) => {
    const data = JSON.parse(JSON.stringify(circle));
    data.invalidated = true; //so it calculates the stats
    data.color = markup.color ? markup.color : color;
    data.aimId = markup.aimUid;
    data.handles.start.x = markup.coordinates[0].x.value;
    data.handles.start.y = markup.coordinates[0].y.value;
    data.handles.end.x = markup.coordinates[1].x.value;
    data.handles.end.y = markup.coordinates[1].y.value;
    const currentState =
      cornerstoneTools.globalImageIdSpecificToolStateManager.saveToolState();
    this.checkNCreateToolForImage(currentState, imageId, "CircleRoi");
    currentState[imageId]["CircleRoi"].data.push(data);
    cornerstoneTools.globalImageIdSpecificToolStateManager.restoreToolState(
      currentState
    );

    const aimExists = this.props.aimList[seriesUID] && this.props.aimList[seriesUID][data.aimId];
    const visibility = aimExists ? this.props.aimList[seriesUID][data.aimId].isDisplayed : false;
    if (aimExists) this.setVisibilityOfShapes(visibility, data.aimId, seriesUID);
  };

  checkUnsavedData = (isCancel, message = "") => {
    if (isCancel === true) {
      if (message === "")
        message = "All unsaved data will be lost! Do you want to continue?";
      var answer = window.confirm(message);
      if (!answer) {
        return 0;
      }
    }
    return 1;
  };

  closeAimEditor = (isCancel, message = "") => {
    const { dirty } = this.state;
    if (dirty) {
      const unsavedData = this.checkUnsavedData(isCancel, message);
      if (!unsavedData) return -1;
    }
    // if aim editor has been cancelled ask to user
    // if (this.state.dirty && !this.checkUnsavedData(isCancel, message)) return;
    if (this.state.selectedAim && !isCancel) {
      this.setState({ aimEdited: true});
    } 

    this.setState({
      showAimEditor: false,
      selectedAim: undefined,
      hasSegmentation: false,
      dirty: false,
    });

    // use clearMultiFrameAimJumpFlags to replace clear-active-aimid
    this.props.dispatch(clearMultiFrameAimJumpFlags()); // this data is rendered so clear the aim Id in props
    this.clearSculptState();
    this.clearSmartBrushState();
    this.renderAims(true);
    this.handleActiveTool();
    return 1;
  };

  clearSculptState = () => {
    const { tools } = cornerstoneTools.store.state;
    const evt = {};
    const selectSculptCursor = false;
    for (let i = 0; i < tools.length; i++) {
      if (tools[i].name === "FreehandRoiSculptor") {
        tools[i]._deselectAllTools(evt, selectSculptCursor);
        return;
      }
    }
  };

  clearSmartBrushState = () => {
    const brushModule = cornerstoneTools.store.modules.segmentation;
    delete brushModule.configuration.applyToImage;
    delete brushModule.configuration.maxInterval;
    delete brushModule.configuration.minInterval;
  };

  // resetViewportWL = () => {
  //   let wwwc = sessionStorage.getItem("wwwc");
  //   const max = parseInt(maxPort);
  //   wwwc = wwwc ? JSON.parse(wwwc) : new Array(max);
  //   wwwc[this.props.activePort] = null;
  //   sessionStorage.setItem('wwwc', JSON.stringify(wwwc));
  // }

  resetViewportImageStatus = () => {
    let imgStatus = sessionStorage.getItem("imgStatus");
    const max = parseInt(maxPort);
    imgStatus = imgStatus ? JSON.parse(imgStatus) : new Array(max);
    imgStatus[this.props.activePort] = null;
    this._explicitlyReset.add(this.props.activePort);
    this.formInvertMap(null, null, true);
    sessionStorage.setItem("imgStatus", JSON.stringify(imgStatus));
  };

  // When a viewport's series is replaced in place (e.g. selecting a different
  // series from the dropdown while the grid is full), the previous series'
  // per-port adjustments (zoom/pan/W-L in imgStatus, invert, wwwc) must not carry
  // over to the new series. Clear them for the given port; formInvertMap on the
  // subsequent reload restores the new series' modality default.
  resetReplacedViewport = (event) => {
    const port =
      event && event.detail && typeof event.detail.port === "number"
        ? event.detail.port
        : this.props.activePort;
    const max = parseInt(maxPort);
    let imgStatus = sessionStorage.getItem("imgStatus");
    imgStatus = imgStatus ? JSON.parse(imgStatus) : new Array(max);
    let invertMap = sessionStorage.getItem("invertMap");
    invertMap = invertMap ? JSON.parse(invertMap) : {};
    let wwwc = sessionStorage.getItem("wwwc");
    wwwc = wwwc ? JSON.parse(wwwc) : new Array(max);

    imgStatus[port] = null;
    delete invertMap[port];
    wwwc[port] = null;
    this._explicitlyReset.add(port);

    sessionStorage.setItem("imgStatus", JSON.stringify(imgStatus));
    sessionStorage.setItem("invertMap", JSON.stringify(invertMap));
    sessionStorage.setItem("wwwc", JSON.stringify(wwwc));
  };

  // deleteViewportWL = () => {
  //   let wwwc = sessionStorage.getItem("wwwc");
  //   const max = parseInt(maxPort);
  //   wwwc = wwwc ? JSON.parse(wwwc) : new Array(max);
  //   wwwc.splice(this.props.activePort, 1);
  //   wwwc.push(null);
  //   sessionStorage.setItem('wwwc', JSON.stringify(wwwc));
  // }

  deleteViewportImageStatus = () => {
    let imgStatus = sessionStorage.getItem("imgStatus");
    let invertMap = sessionStorage.getItem("invertMap");
    invertMap = invertMap ? JSON.parse(invertMap) : {};
    delete invertMap[this.props.activePort];
    const newInvertMap = {};
    for (let port in invertMap) {
      if (port < this.props.activePort) newInvertMap[port] = invertMap[port];
      if (port > this.props.activePort) newInvertMap[port - 1] = invertMap[port];
    }
    const max = parseInt(maxPort);
    imgStatus = imgStatus ? JSON.parse(imgStatus) : new Array(max);
    imgStatus.splice(this.props.activePort, 1);
    imgStatus.push(null);
    sessionStorage.setItem("imgStatus", JSON.stringify(imgStatus));
    sessionStorage.setItem("invertMap", JSON.stringify(newInvertMap));
  };

  closeViewport = (index) => {
    if (this.state.hiding) this.hideShow(index);
    this.unFuseBeforeClose({detail: {source: 'close'}});
    const { showAimEditor, dirty } = this.state;
    const { series, seriesAddition } = this.props;
    const { projectID, patientID, studyUID, seriesUID } = series[index];
    const { multiFrameIndex } = seriesAddition[index];
    // closes the active viewport
    if (showAimEditor && dirty) {
      window.alert(
        "Before closing the viewport you should first close the aim editor!"
      );
      return;
    }

    try {
      let key = `${projectID}-${patientID}-${studyUID}-${seriesUID}`;
      key = multiFrameIndex ? `${key}-${multiFrameIndex}`: key;
      const gridIndex = parseInt(this.state.dataIndexMap[key]);
      const newData = _.cloneDeep(this.state.data);
      const newDataIndexMap = { ...this.state.dataIndexMap };
      // build the from the uids
      // get the index number using the key
      // delete key from the object
      // splice the state data
      newData.splice(gridIndex, 1);
      delete newDataIndexMap[key];
      for (let key in newDataIndexMap) {
        if (newDataIndexMap[key] > gridIndex) {
          newDataIndexMap[key] -= 1;
        }
      }
      this.props.dispatch(closeSerie());
      this.deleteViewportImageStatus();
      const { width, height } = getVPDimensions(newData.length);
      this.setState({ data: newData, dataIndexMap: newDataIndexMap, width, height  });
      // this.jumpToAims(" close viewport - jumpToAims");
      // this.renderAims(false, " close viewport - renderaimr");
      // this.props.onSwitchView("search");
      window.dispatchEvent(new CustomEvent("unfuse"));
    } catch (err) {
      console.error(err);
    }
  };

  handleHideAnnotations = () => {
    this.setState({ showAnnDetails: false });
  };

  getMarkupTypesForAim = (aimUid, isFused) => {
    let markupTypes = [];
    try {
      let imageAnnotations =
        this.props.seriesAddition[this.props.activePort].imageAnnotations;
      if (!imageAnnotations) {
        // if isfused, get all image annotations
        if (isFused) {
          imageAnnotations = {};
          this.props.seriesAddition.forEach((serie) => {
            imageAnnotations = { ...imageAnnotations, ...serie.imageAnnotations};
          })
        } else return undefined;
      }
      Object.entries(imageAnnotations).forEach(([key, values]) => {
        values.forEach((value) => {
          if (value.aimUid === aimUid) markupTypes.push(value.markupType);
        });
      });
    } catch (error) {
      console.error(error);
    }
    return markupTypes;
  };
  // this is in aimEditor. should be somewhare common so both can use (the new aimapi library)
  parseImgeId = (imageId) => {
    if (imageId && imageId.includes("objectUID=")) {
      return imageId.split("objectUID=")[1];
    }
    if (imageId && imageId.includes("wadors")) {
      return imageId.split("/instances/").pop();
    }
    return imageId.split("/").pop();
  };

  newImage = (event, index) => {
    let { imageId } = event.detail.image;
    imageId = this.parseImgeId(imageId); //strip from cs imagePath to imageId
    const { activePort } = this.props;
    const tempData = [...this.state.data];
    const activeElement = cornerstone.getEnabledElements()[activePort];
    let data = [];
    if (activeElement) {  
      data = cornerstoneTools.getToolState(
        activeElement.element,
        "stack"
      ).data; 
    
      tempData[activePort].stack = data[0];
      Object.assign(tempData[activePort].stack, data[0]);
      // set the state to preserve the imageId
      // this.setState({ data: tempData });
      // // dispatch to write the newImageId to store
      event.detail.viewportIndex = index;
      this.props.dispatch(updateImageId(imageId, event.detail.viewportIndex));
      const yaw = event.detail;
      window.dispatchEvent(new CustomEvent("newImage", { detail: yaw }));
    }
  };

  onAnnotate = () => {
    this.setState({ showAimEditor: true });
  };

  handleClose = (i) => {
    if (this.props.activePort !== i) {
      this.setActive(i);
      return;
    }
    this.detachScrollListenersFor(i);
    this.closeViewport(i);
  };

  // Triggered by event from right bar to jump to the image of aim
  jumpToAimImage = (event) => {
    // seperate this function to handle both
    // if there are multiframe data call get image stack and pass frame data etc
    const { seriesAddition, series, activePort } = this.props;
    const { aimId, index, imageID, frameNo } = event.detail;

    const imageIndex = this.getImageIndex(
      seriesAddition[index],
      this.state.data[index].stack.imageIds,
      aimId
    );

    const { hasMultiframe } = seriesAddition[activePort];

    // TODO: if jumping on the same multiframe series it shouldn't call the getData
    if (!hasMultiframe) {
      this.jumpToImage(imageIndex, index);
    } else if (
      hasMultiframe &&
      !seriesAddition[activePort].multiFrameMap[imageID]
    ) {
      this.setState({ isLoading: true });
      this.getData(null, null, "jumpToAimImage 1");
    } else {
      const multiFrameIndex = seriesAddition[activePort].multiFrameMap[imageID];
      this.getData(`${multiFrameIndex}-${index}`, frameNo, "jumpToAimImage 2");
    }
  };

  // Don't take the activePort Index from props because store updates late so
  // activePort may be null while the event is triggered
  jumpToImage = (imageIndex, activePortIndex) => {
    const newData = this.state.data.map((port, i) =>
      i === activePortIndex
        ? { ...port, stack: { ...port.stack, currentImageIdIndex: parseInt(imageIndex, 10) } }
        : port
    );
    this.setState({ data: newData });
    this.props.dispatch(clearMultiFrameAimJumpFlags());
  };

  handleJumpChange = (i, event) => {
    if (this.props.activePort !== i) {
      this.setActive(i);
      return;
    }
    let imageIndex = event.target.value - 1;
    const images = this.state.data[this.props.activePort].stack.imageIds;
    // check if there is such an image
    if (isNaN(imageIndex) || !images[imageIndex]) return;
    this.jumpToImage(imageIndex, i);
  };

  // Overlay (info) visibility is a single global toggle that applies to every
  // viewport in the grid. It survives prev/next navigation and is reset only by
  // "Close All". The per-viewport dot and Ctrl+I both drive the same flag.
  toggleOverlay = () => {
    this.props.dispatch(toggleAllOverlays());
  };

  reorderStudyList = (list, worklistID) => {
    try {
      const map = {
        desc: 'studyDescription',
        sb_name: 'subjectName',
        pr_name: 'projectID',
        study_date: 'studyDate',
        due: 'worklistDuedate',
        studyUID: 'studyUID',
        completeness: 'completeness'
      };
  
      const sorts = JSON.parse(sessionStorage.getItem('sortBy'));
      if (!sorts || !sorts[worklistID]) return list;
  
      const filters = sorts[worklistID];
      // Apply sorting
      list.sort((a, b) => {
        for (const filter of filters) {
          const field = map[filter.id];

          if (!field) continue;
  
          let aValue = a[field];
          let bValue = b[field];
  
          // Normalize nulls
          if (aValue === null || aValue === undefined) aValue = '';
          if (bValue === null || bValue === undefined) bValue = '';
  
          // Convert dates if applicable
          if (field.toLowerCase().includes('date')) {
            aValue = aValue ? new Date(aValue) : new Date(0);
            bValue = bValue ? new Date(bValue) : new Date(0);
          }
  
          let result;
          if (typeof aValue === 'string' && typeof bValue === 'string') {
            result = aValue.localeCompare(bValue);
          } else {
            result = aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
          }
  
          if (result !== 0) return filter.desc ? -result : result;
        }
        return 0; // fallback if all filters are equal
      });
      return list;
    } catch (err) {
      console.error(err);
      return list;
    }
  };

  // --- Mammogram pagination ---

  /** True when the currently open series are all mammograms and there is stored page data. */
  isMammogramOpen = () => {
    const { series, mammogramSeries } = this.props;
    const hasMammoSeries = !!(mammogramSeries && mammogramSeries.length > 0);
    const hasOpenMG = !!(series && series.some(s => s && (s.examType || s.modality)?.toUpperCase() === 'MG'));
    return hasMammoSeries && hasOpenMG;
  };

  /** True when pageOrder navigation is active (Case 1). */
  isPageOrderNav = () => this.props.pageOrderSeries && this.props.pageOrderSeries.length > 0;

  /** True when there is at least one more page of mammogram series to load. */
  hasNextMammoPage = () => {
    if (this.isPageOrderNav()) return false;
    const { mammogramSeries, mammogramPageIndex } = this.props;
    return (mammogramPageIndex + 1) * parseInt(maxPort) < mammogramSeries.length;
  };

  /** True when the user is past the first page and can go back. */
  hasPrevMammoPage = () => {
    if (this.isPageOrderNav()) return false;
    return this.props.mammogramPageIndex > 0;
  };

  /** True when there is a higher pageOrder page available. */
  hasNextPageOrderPage = () => {
    const { pageOrderSeries, currentPageOrder } = this.props;
    return pageOrderSeries.some(s => s.pageOrder === currentPageOrder + 1);
  };

  /** True when the user is past page 1 in pageOrder navigation. */
  hasPrevPageOrderPage = () => {
    return this.props.currentPageOrder > 1;
  };

  /** Current page number and total page count for the prev/next indicator. */
  getPageInfo = () => {
    if (this.isPageOrderNav()) {
      const { pageOrderSeries, currentPageOrder } = this.props;
      const total = (pageOrderSeries || []).reduce((m, s) => Math.max(m, s.pageOrder || 1), 1);
      return { current: currentPageOrder || 1, total };
    }
    const { mammogramSeries, mammogramPageIndex } = this.props;
    const pageSize = parseInt(maxPort) || 1;
    const total = mammogramSeries && mammogramSeries.length
      ? Math.ceil(mammogramSeries.length / pageSize)
      : 1;
    return { current: (mammogramPageIndex || 0) + 1, total };
  };

  /** Clears the grid and loads the next pageOrder page. */
  clearPageSessionStorage = () => {
    this._explicitlyReset.clear();
    sessionStorage.setItem('invertMap', JSON.stringify({}));
    sessionStorage.setItem('imgStatus', JSON.stringify([]));
  };

  /**
   * Force reload local viewport image stacks after a page navigation that
   * changes the open series. componentDidUpdate's branch that calls getData
   * relies on series length increasing or activePort UID changing, so it
   * misses the case where a page has fewer series than before.
   */
  forceViewportRefresh = () => {
    setTimeout(() => {
      this.setState({ isLoading: true, data: [], dataIndexMap: {} }, () => {
        this.getViewports();
        // Re-apply saved displayState (from pageOrderSeries + _savedDisplayStates)
        // into sessionStorage so Cornerstone picks up window/level, zoom, etc.
        // componentDidUpdate skips this when series count changes between pages.
        this.applyDisplayStateToSession();
        this.getData(null, null, 'forceViewportRefresh', true);
      });
    }, 0);
  };

  /**
   * The worklist id of the currently open study, or null. Paginated series
   * (mammogram/pageOrder) are rebuilt from mammogramSeries/pageOrderSeries, which
   * don't carry worklistID, so page navigation must re-attach it from the live
   * grid — otherwise the "Next Study" button loses track of the worklist.
   */
  getCurrentWorklistID = () => {
    const s = (this.props.series || []).find(x => x && x.worklistID);
    return s ? s.worklistID : null;
  };

  handlePageOrderNext = () => {
    const { pageOrderSeries, currentPageOrder } = this.props;
    const worklistID = this.getCurrentWorklistID();
    const nextPage = currentPageOrder + 1;
    const nextSeries = pageOrderSeries
      .filter(s => s.pageOrder === nextPage)
      .sort((a, b) => (a.significanceOrder || 0) - (b.significanceOrder || 0));
    if (!nextSeries.length) return;

    this.clearMammoSelection();
    this.clearPageSessionStorage();
    this.props.dispatch(clearGrid());
    this.props.dispatch(setPageOrder(nextPage));
    openSeriesInDisplay({
      dispatch: this.props.dispatch,
      navigate: () => {},
      openSeries: [],
      series: nextSeries,
      worklistID,
      existingData: pageOrderSeries,
    });
    this.forceViewportRefresh();
  };

  /** Clears the grid and loads the previous pageOrder page. */
  handlePageOrderPrev = () => {
    const { pageOrderSeries, currentPageOrder } = this.props;
    const worklistID = this.getCurrentWorklistID();
    const prevPage = currentPageOrder - 1;
    if (prevPage < 1) return;

    const prevSeries = pageOrderSeries
      .filter(s => s.pageOrder === prevPage)
      .sort((a, b) => (a.significanceOrder || 0) - (b.significanceOrder || 0));

    this.clearMammoSelection();
    this.clearPageSessionStorage();
    this.props.dispatch(clearGrid());
    this.props.dispatch(setPageOrder(prevPage));
    openSeriesInDisplay({
      dispatch: this.props.dispatch,
      navigate: () => {},
      openSeries: [],
      series: prevSeries,
      worklistID,
      existingData: pageOrderSeries,
    });
    this.forceViewportRefresh();
  };

  /** Clears the grid and loads the next group of MAMMO_PAGE_SIZE series. */
  handleMammoNext = () => {
    const { mammogramSeries, mammogramPageIndex } = this.props;
    const worklistID = this.getCurrentWorklistID();
    const nextPage = mammogramPageIndex + 1;
    const pageSize = parseInt(maxPort);
    const start = nextPage * pageSize;
    const nextSeries = mammogramSeries.slice(start, start + pageSize);
    if (!nextSeries.length) return;

    this.clearMammoSelection();
    this.clearPageSessionStorage();
    this.props.dispatch(clearGrid());
    this.props.dispatch(setMammogramPage(nextPage));
    openSeriesInDisplay({
      dispatch: this.props.dispatch,
      navigate: () => {},
      openSeries: [],
      series: nextSeries,
      worklistID,
      existingData: mammogramSeries,
    });
    this.forceViewportRefresh();
  };

  /** Clears the grid and loads the previous group of MAMMO_PAGE_SIZE series. */
  handleMammoPrev = () => {
    const { mammogramSeries, mammogramPageIndex } = this.props;
    const worklistID = this.getCurrentWorklistID();
    const prevPage = mammogramPageIndex - 1;
    if (prevPage < 0) return;

    const pageSize = parseInt(maxPort);
    const start = prevPage * pageSize;
    const prevSeries = mammogramSeries.slice(start, start + pageSize);

    this.clearMammoSelection();
    this.clearPageSessionStorage();
    this.props.dispatch(clearGrid());
    this.props.dispatch(setMammogramPage(prevPage));
    openSeriesInDisplay({
      dispatch: this.props.dispatch,
      navigate: () => {},
      openSeries: [],
      series: prevSeries,
      worklistID,
      existingData: mammogramSeries,
    });
    this.forceViewportRefresh();
  };

  /** True when the series in viewport `i` is a mammogram (MG). */
  isMGViewport = (i) => {
    const s = this.props.series && this.props.series[i];
    return !!s && (s.examType || s.modality)?.toUpperCase() === 'MG';
  };

  /**
   * Viewport click handler. Shift+click an MG viewport toggles its
   * expand-selection (same as clicking the mammo-select dot); a plain click
   * just makes the viewport active.
   */
  handleViewportClick = (e, i) => {
    if (e.shiftKey && this.isMGViewport(i)) {
      this.handleMammoDotClick(i);
      return;
    }
    this.setActive(i);
  };

  /** Toggle selection of a viewport dot. Max 2 at a time. */
  handleMammoDotClick = (index) => {
    const { selectedPorts } = this.state;
    const next = new Set(selectedPorts);
    if (next.has(index)) {
      next.delete(index);
    } else {
      if (next.size >= 2) {
        toast.warn("Only two viewports can be selected at a time.", {
          position: "top-right",
          autoClose: 3000,
        });
        return;
      }
      next.add(index);
    }
    this.setState({ selectedPorts: next });
  };

  /**
   * EXPAND: if two viewports are selected, show them side by side.
   * Otherwise fall back to the standard single-viewport hideShow.
   * RESTORE: return to the standard grid layout.
   */
  handleMammoExpand = () => {
    const { activePort } = this.props;
    const { selectedPorts, mammoExpanded, hiding, containerHeight, data } = this.state;

    if (mammoExpanded) {
      this.restoreMammoExpand();
      return;
    }

    if (hiding) {
      this.hideShow(activePort);
      return;
    }

    if (selectedPorts.size === 2) {
      // selectedArr preserves insertion order: [firstSelected, secondSelected]
      const selectedArr = Array.from(selectedPorts);
      const hidden = new Set(data.map((_, i) => i).filter(i => !selectedArr.includes(i)));
      this.setState(
        { mammoExpanded: true, width: "50%", height: containerHeight, hiddenPorts: hidden, expandedOrder: selectedArr },
        () => window.dispatchEvent(new CustomEvent("resize", { detail: { isMaximize: true } }))
      );
    } else {
      this.hideShow(activePort);
    }
  };

  /** Restore all viewports to the standard grid layout and clear dot selections. */
  restoreMammoExpand = () => {
    this.setState(
      { mammoExpanded: false, selectedPorts: new Set(), hiddenPorts: new Set(), expandedOrder: null, trimMode: false, trimmedDimensions: {} },
      () => {
        this.getViewports();
        window.dispatchEvent(new CustomEvent("resize", { detail: { isMaximize: false } }));
      }
    );
  };

  /** Clear mammogram selection state (dots + expand). Called on NEXT and new study. */
  clearMammoSelection = () => {
    this.setState({ selectedPorts: new Set(), mammoExpanded: false, hiddenPorts: new Set(), expandedOrder: null, trimMode: false, trimmedDimensions: {} });
  };

  handleTrimMode = () => {
    // Trim is meaningless/corrupting with a single viewport (one open series or a
    // maximized viewport), so ignore it in those states.
    const openViewportCount = Array.isArray(this.props.series) ? this.props.series.filter(Boolean).length : 0;
    if (openViewportCount <= 1 || this.state.hiding) return;
    const next = !this.state.trimMode;
    const { expandedOrder, hiddenPorts, data } = this.state;
    // When expanded: trim only the 2 visible expanded viewports.
    // When not expanded: trim all visible viewports.
    const targetIndices = expandedOrder
      ? expandedOrder
      : data.map((_, i) => i).filter(i => !hiddenPorts.has(i));

    const resizeTargets = () => {
      setTimeout(() => {
        targetIndices.forEach(i => {
          try {
            const elements = cornerstone.getEnabledElements();
            const el = elements[i] && elements[i].element;
            if (el) cornerstone.resize(el, true);
          } catch (e) {}
        });
      }, 50);
    };

    if (!next) {
      this.setState({ trimMode: false, trimmedDimensions: {} }, resizeTargets);
      return;
    }

    const trimmedDimensions = {};
    targetIndices.forEach(i => {
      try {
        const containerEl = this.viewportRefs[i] && this.viewportRefs[i].current;
        const elements = cornerstone.getEnabledElements();
        const el = elements[i] && elements[i].element;
        if (!containerEl || !el) return;
        const enabledEl = cornerstone.getEnabledElement(el);
        const image = enabledEl && enabledEl.image;
        if (!image) return;
        const imageAspect = image.columns / image.rows;
        const containerW = containerEl.clientWidth;
        const containerH = containerEl.clientHeight;
        if (imageAspect < containerW / containerH) {
          // Portrait image: black bars on sides → shrink width
          trimmedDimensions[i] = { width: Math.round(containerH * imageAspect) + 'px', height: null };
        } else {
          // Landscape image: black bars top/bottom → shrink height
          trimmedDimensions[i] = { width: null, height: Math.round(containerW / imageAspect) + 'px' };
        }
      } catch (e) {}
    });

    this.setState({ trimMode: true, trimmedDimensions }, resizeTargets);
  };

  // --- End mammogram pagination ---

  /** Re-fetch series after reorder save and reload the display with page 1. */
  refreshAfterReorder = async () => {
    const active = this.props.series[this.props.activePort] || {};
    const { projectID, patientID, studyUID } = active;
    if (!projectID || !patientID || !studyUID) return;
    try {
      let { data: series } = await getSeries(projectID, patientID, studyUID, false);
      if (!series || series.length === 0) {
        ({ data: series } = await getSeries(projectID, patientID, studyUID, true));
      }
      series = (series || []).filter(isSupportedModality);
      if (series.length === 0) return;

      const significant = series.filter(s => s.significanceOrder != null);
      const hasPageOrder = significant.length > 0 && significant.some(s => s.pageOrder != null);
      const maxPort = parseInt(sessionStorage.getItem('maxPort'));

      // No pageOrder: build the single-page list from significance order (shared
      // with the Layout modal and the other open entry points). Resolved before
      // the batched dispatches below since it may hit the significantseries endpoint.
      const orderedFallback = hasPageOrder
        ? null
        : await getSignificanceOrderedSeries(series, { projectID, patientID, studyUID });

      // Batch dispatches so React doesn't render the transient empty-openSeries state
      // (which would trigger <Redirect> back to the search/list view).
      unstable_batchedUpdates(() => {
        this.clearMammoSelection();
        this.clearPageSessionStorage();
        this.props.dispatch(clearGrid());
        this.props.dispatch(setSeriesData(projectID, patientID, studyUID, series, true));

        if (hasPageOrder) {
          this.props.dispatch(setPageOrderSeries(significant));
          const pageOne = significant
            .filter(s => s.pageOrder === 1)
            .sort((a, b) => (a.significanceOrder || 0) - (b.significanceOrder || 0));
          openSeriesInDisplay({
            dispatch: this.props.dispatch,
            navigate: () => {},
            openSeries: [],
            series: pageOne.length ? pageOne : significant.slice(0, maxPort),
            existingData: series,
          });
        } else if (orderedFallback && orderedFallback.length > 0) {
          // Significant series, no pageOrder — single page, Prev/Next disabled.
          this.props.dispatch(clearMammogramSeries());
          openSeriesInDisplay({
            dispatch: this.props.dispatch,
            navigate: () => {},
            openSeries: [],
            series: orderedFallback,
            existingData: series,
          });
        } else {
          // Genuine mammogram viewing (no significant series): paginate via Next/Prev.
          this.props.dispatch(setMammogramSeries(series, studyUID));
          openSeriesInDisplay({
            dispatch: this.props.dispatch,
            navigate: () => {},
            openSeries: [],
            series: series.slice(0, maxPort),
            existingData: series,
          });
        }
      });
      this.forceViewportRefresh();
    } catch (err) {
      console.error('refreshAfterReorder error', err);
    }
  };

  // --- Display State Restore ---

  applyDisplayStateToSession = () => {
    const { series, pageOrderSeries } = this.props;
    if (!series || series.length === 0) return;

    // Build seriesUID → displayState map. pageOrderSeries carries the full
    // significant-series records from the backend (including displayState).
    // openSeries entries (series[i]) may also carry it if addToGrid preserved it.
    // _savedDisplayStates holds in-session saves so they survive prev/next
    // navigation before the backend data is refetched.
    const displayStateMap = {};
    (pageOrderSeries || []).forEach(s => {
      if (s && s.displayState) displayStateMap[s.seriesUID] = s.displayState;
    });
    series.forEach(s => {
      if (s && s.displayState) displayStateMap[s.seriesUID] = s.displayState;
    });
    this._savedDisplayStates.forEach((displayState, seriesUID) => {
      displayStateMap[seriesUID] = displayState;
    });

    if (Object.keys(displayStateMap).length === 0) return;

    const invertMap = JSON.parse(sessionStorage.getItem('invertMap') || '{}');
    const imgStatus = JSON.parse(sessionStorage.getItem('imgStatus') || '[]');
    let changed = false;

    for (let i = 0; i < series.length; i++) {
      const s = series[i];
      if (!s) continue;
      const displayState = displayStateMap[s.seriesUID];
      if (!displayState) continue;
      // Only apply saved state if no live session value exists for this viewport
      if (displayState.invertMap !== undefined && invertMap[i] == null && !this._explicitlyReset.has(i)) {
        invertMap[i] = displayState.invertMap;
        changed = true;
      }
      if (displayState.imageStatus && imgStatus[i] == null && !this._explicitlyReset.has(i)) {
        imgStatus[i] = displayState.imageStatus;
        changed = true;
      }
    }

    if (changed) {
      sessionStorage.setItem('invertMap', JSON.stringify(invertMap));
      sessionStorage.setItem('imgStatus', JSON.stringify(imgStatus));
    }
  };

  /**
   * Restore the global overlay (info) visibility flag from the saved per-series
   * displayState. The flag is global, but it's persisted onto every saved
   * series (see handleSaveState), so "any series hidden ⇒ hidden". This runs on
   * study load (mount + when pageOrderSeries changes), NOT on prev/next, so an
   * in-session toggle is preserved while paging through a study.
   */
  restoreGlobalOverlay = () => {
    const { pageOrderSeries, series } = this.props;
    const records = [...(pageOrderSeries || []), ...(series || [])];
    const anyHidden = records.some(s => s && s.displayState && s.displayState.hideOverlay);
    if (anyHidden !== this.props.isAllOverlayHidden) {
      this.props.dispatch(setAllOverlays(anyHidden));
    }
  };

  // --- End Display State Restore ---

  // --- Save Image Status ---

  handleSaveState = async () => {
    const { series } = this.props;
    if (!series || series.length === 0) return;

    const invertMap = JSON.parse(sessionStorage.getItem('invertMap') || '{}');
    const imgStatus = JSON.parse(sessionStorage.getItem('imgStatus') || '[]');
    // Overlay visibility is a single global flag, persisted onto every
    // significant series (see executeSaveStatus).
    const hideOverlay = !!this.props.isAllOverlayHidden;

    // Collect series with modified per-viewport image state (window/level,
    // zoom, invert).
    const modifiedSeries = [];
    for (let i = 0; i < series.length; i++) {
      if (!series[i]) continue;
      const hasInvert = invertMap[i] !== undefined;
      const hasImgStatus = imgStatus[i] !== undefined && imgStatus[i] !== null;
      if (hasInvert || hasImgStatus) {
        modifiedSeries.push({
          ...series[i],
          viewportIndex: i,
          displayState: {
            invertMap: invertMap[i] || false,
            imageStatus: imgStatus[i] || {},
          },
        });
      }
    }

    const ref = series.find(s => s) || {};
    const projectID = ref.projectID;
    const patientID = ref.patientID || ref.subjectID;
    const studyUID = ref.studyUID;

    try {
      const { data: currentSigSeries } = await getSignificantSeries(projectID, patientID, studyUID);
      const sigUIDs = new Set((currentSigSeries || []).map(s => s.seriesUID));
      // Save State now persists the current grid layout as well, so every open
      // series becomes significant. Warn when that adds new ones.
      const notYetSignificant = series.filter(s => s && !sigUIDs.has(s.seriesUID));
      const saveData = { modifiedSeries, currentSigSeries: currentSigSeries || [], projectID, patientID, studyUID, hideOverlay };

      if (notYetSignificant.length > 0) {
        this.setState({ showSaveStatusWarning: true, pendingSaveStatusData: saveData });
      } else {
        await this.executeSaveStatus(saveData);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch significant series.');
    }
  };

  executeSaveStatus = async ({ modifiedSeries, currentSigSeries, projectID, patientID, studyUID, hideOverlay }) => {
    const { series, currentPageOrder } = this.props;
    const pageOrder = currentPageOrder || 1;

    // Preserve significant series on OTHER pages only. Drop the current page's
    // stored occupants (the on-screen grid below becomes this page's
    // authoritative layout) and any stale entry for a series that is now open
    // here (e.g. opened/swapped in via the series dropdown — it moves to this
    // page). Without this, swapping or closing a viewport leaves the old series
    // in the same page/slot, producing a duplicate slot or a series on two
    // pages, which corrupts page navigation.
    const openUIDs = new Set(series.filter(Boolean).map(s => s.seriesUID));
    const sigMap = {};
    currentSigSeries.forEach(s => {
      const samePage = Number(s.pageOrder != null ? s.pageOrder : 1) === pageOrder;
      if (samePage || openUIDs.has(s.seriesUID)) return;
      sigMap[s.seriesUID] = { ...s };
    });

    // Capture the current on-screen grid as this page's layout: viewport index
    // -> significanceOrder, current page -> pageOrder. Preserve each series'
    // stored displayState (live edits are merged in below).
    series.forEach((s, i) => {
      if (!s) return;
      const uid = s.seriesUID;
      const prev = currentSigSeries.find(c => c.seriesUID === uid);
      sigMap[uid] = { ...(prev || {}), seriesUID: uid, significanceOrder: i + 1, pageOrder };
    });

    // Apply live image status for the series the user adjusted (merge so we
    // don't drop any other displayState keys already stored).
    modifiedSeries.forEach(s => {
      sigMap[s.seriesUID] = {
        ...(sigMap[s.seriesUID] || {}),
        displayState: { ...((sigMap[s.seriesUID] || {}).displayState || {}), ...s.displayState },
      };
    });

    // The overlay flag is global: stamp the current value onto every
    // significant series so restore is consistent regardless of which series
    // the user reopens.
    Object.keys(sigMap).forEach(uid => {
      sigMap[uid] = {
        ...sigMap[uid],
        displayState: { ...(sigMap[uid].displayState || {}), hideOverlay: !!hideOverlay },
      };
    });

    if (Object.keys(sigMap).length === 0) {
      // No significant series to attach state to (nothing saved server-side).
      this.setState({ showSaveStatusWarning: false, pendingSaveStatusData: null });
      toast.info('No series state to save.');
      return;
    }

    try {
      await setSignificantSeries(projectID, patientID, studyUID, Object.values(sigMap), true);

      // Clear saved entries from session storage
      const invertMap = JSON.parse(sessionStorage.getItem('invertMap') || '{}');
      const imgStatus = JSON.parse(sessionStorage.getItem('imgStatus') || '[]');
      const savedUIDs = new Set(modifiedSeries.map(s => s.seriesUID));
      for (let i = 0; i < series.length; i++) {
        if (series[i] && savedUIDs.has(series[i].seriesUID)) {
          delete invertMap[i];
          imgStatus[i] = null;
        }
      }
      sessionStorage.setItem('invertMap', JSON.stringify(invertMap));
      sessionStorage.setItem('imgStatus', JSON.stringify(imgStatus));

      // Fetch updated state and reconstruct session storage
      const { data: updatedSigSeries } = await getSignificantSeries(projectID, patientID, studyUID);
      const newInvertMap = { ...invertMap };
      const newImgStatus = [...imgStatus];

      (updatedSigSeries || []).forEach(sig => {
        if (!sig.displayState) return;
        const vpIndex = series.findIndex(s => s && s.seriesUID === sig.seriesUID);
        if (vpIndex === -1) return;
        if (sig.displayState.invertMap !== undefined) newInvertMap[vpIndex] = sig.displayState.invertMap;
        if (sig.displayState.imageStatus) newImgStatus[vpIndex] = sig.displayState.imageStatus;
      });

      sessionStorage.setItem('invertMap', JSON.stringify(newInvertMap));
      sessionStorage.setItem('imgStatus', JSON.stringify(newImgStatus));

      // Cache the freshly-saved displayState by seriesUID so navigating away and
      // back can re-apply it. This avoids re-fetching from the backend mid-session.
      (updatedSigSeries || []).forEach(sig => {
        if (sig && sig.seriesUID && sig.displayState) {
          this._savedDisplayStates.set(sig.seriesUID, sig.displayState);
        }
      });

      // Trigger Cornerstone re-render to reflect saved state
      const elements = cornerstone.getEnabledElements();
      elements.forEach(({ element }) => {
        try { cornerstone.updateImage(element); } catch (e) {}
      });

      toast.success('Image status and layout saved.');
      this.setState({ showSaveStatusWarning: false, pendingSaveStatusData: null });
    } catch (err) {
      console.error(err);
      toast.error('Failed to save image status.');
    }
  };

  /**
   * Live per-series displayState (window/level, zoom, invert, overlay) for the
   * series currently open in the viewer, keyed by seriesUID. Passed to the
   * Series Order modal so saving order also persists the user's in-session
   * image adjustments. Only includes keys that have a live value so it merges
   * onto stored displayState without wiping it.
   */
  buildLiveDisplayStateMap = () => {
    const { series } = this.props;
    const invertMap = JSON.parse(sessionStorage.getItem('invertMap') || '{}');
    const imgStatus = JSON.parse(sessionStorage.getItem('imgStatus') || '[]');
    const hideOverlay = !!this.props.isAllOverlayHidden;
    const map = {};
    (series || []).forEach((s, i) => {
      if (!s) return;
      const override = { hideOverlay };
      // Mirror executeSaveStatus's modifiedSeries: a viewport the user has touched
      // (including a RESET, which sets invertMap and nulls imgStatus) must emit the
      // full live state — crucially imageStatus: {} on reset — so it OVERRIDES the
      // stored displayState in the modal's shallow merge. Otherwise a reset
      // viewport keeps the old zoom/pan. Untouched viewports emit only hideOverlay
      // so their stored state is preserved.
      const hasInvert = invertMap[i] !== undefined;
      const hasImgStatus = imgStatus[i] != null;
      if (hasInvert || hasImgStatus) {
        override.invertMap = invertMap[i] || false;
        override.imageStatus = imgStatus[i] || {};
      }
      map[s.seriesUID] = override;
    });
    return map;
  };

  /**
   * The ordered series the user can currently navigate in the display grid, so
   * the Layout modal can mirror exactly what is on screen (and across Prev/Next
   * pages) rather than rebuilding the grid from backend significance alone. This
   * matters when series descriptions are missing and seriesNo collide, which make
   * the series indistinguishable in the modal's unordered list.
   *
   * Returns null when pageOrder navigation is active — in that case the saved
   * pageOrder/significanceOrder layout is authoritative and the modal rebuilds it
   * from that (the display is driven by the same data, so they already match).
   */
  buildLiveGridSeries = () => {
    if (this.isPageOrderNav()) return null;
    const { series, mammogramSeries } = this.props;
    // Mammogram pagination: the full list in navigation order (page N = the
    // Nth chunk). Otherwise the currently open viewports (the single page).
    const source = mammogramSeries && mammogramSeries.length > 0 ? mammogramSeries : series;
    return (source || []).filter(Boolean);
  };

  // --- End Save Image Status ---

  openNextWLStudy = async (worklistID, studyUID) => {
    try {
      // No worklist context (e.g. study opened outside a worklist) — nothing to
      // step through. Guard before any backend call so we never request the
      // worklist "null".
      if (!worklistID) {
        toast.info("This study isn't open from a worklist", {
          position: "top-right",
          autoClose: 5000
        });
        return;
      }

      // The user's drag-drop/sort order is cached per worklist in sortedListMap,
      // but it's only written once the worklist's DragDropTable has rendered. When
      // the study was opened before that ran (fast click, deep link, cleared
      // session), fall back to the worklist's canonical order from the backend so
      // Next Study still works instead of dead-ending on a toast.
      const sortedData = JSON.parse(sessionStorage.getItem("sortedListMap")) || {};
      let filteredWorklist = sortedData[worklistID] || [];

      if (!filteredWorklist.length) {
        const { data } = await getStudiesOfWorklist(sessionStorage.getItem("username"), worklistID);
        filteredWorklist = Array.isArray(data) ? data : [];
      }

      if (!filteredWorklist.length) {
        toast.info("No studies found for this worklist", {
          position: "top-right",
          autoClose: 5000
        });
        return;
      }

      const currentIndex = filteredWorklist.findIndex(st => st.studyUID === studyUID);

      if (currentIndex === -1) {
        toast.error("Current study not found in the worklist", {
          position: "top-right",
          autoClose: 5000
        });
        return;
      }

      if (currentIndex === filteredWorklist.length - 1) {
        toast.info("You reached the end of the worklist", {
          position: "top-right",
          autoClose: 5000
        });
        return;
      }

      // Only now that we are definitely opening the next study, reset the study-
      // scoped UI (overlays, fusion, invert). Doing this here — not in the toolbar
      // handler — keeps the current study intact when the above guards bail out.
      this.props.dispatch(setAllOverlays(false));
      window.dispatchEvent(new CustomEvent("unfuse"));
      this.formInvertMap(false, null, null, true);

      // Move to next study
      this.props.displayNextStudy(filteredWorklist[currentIndex + 1], worklistID);
    } catch (error) {
      console.error("Error opening next study:", error);
    }
  };

  shareStudy = async () => {
    if (this.state.sharing) return;
    const { series, activePort, aimList } = this.props;
    const active = series[activePort];
    if (!active) return;

    const { patientID, studyUID, seriesUID } = active;
    const seriesAims = aimList[seriesUID] || {};
    const firstAimID = Object.keys(seriesAims)[0];

    const bodyArr = [{
      subject: patientID,
      study: studyUID,
      ...(firstAimID && { aimuid: firstAimID }),
    }];

    this.setState({ sharing: true });
    try {
      await shareStudies(bodyArr);
    } finally {
      this.setState({ sharing: false });
    }
  };

  render() {
    const { series, activePort, updateProgress, updateTreeDataOnSave } =
      this.props;
    const {
      showAimEditor,
      selectedAim,
      hasSegmentation,
      activeLabelMapIndex,
      data,
      activeTool,
    } = this.state;
    // if (this.state.data[0])
    // console.log(this.state.data[0].stack.imageIds.length);
    // if (this.state.redirect) return <Redirect to="/list" />;
    const redirect = mode === "teaching" ? "search" : "list";
    let invertMap = sessionStorage.getItem("invertMap");
    invertMap = invertMap ? JSON.parse(invertMap) : {};
    const { trimMode, width: stateWidth } = this.state;
    // Trim needs at least two side-by-side viewports to fit against. With a
    // single open series, or a single maximized viewport (hiding), there is
    // nothing to trim against and it corrupts the layout — so disable it.
    const openViewportCount = Array.isArray(series) ? series.filter(Boolean).length : 0;
    const trimDisabled = openViewportCount <= 1 || this.state.hiding;
    const pageInfo = this.getPageInfo();
    const prevDisabled = this.isPageOrderNav() ? !this.hasPrevPageOrderPage() : !this.hasPrevMammoPage();
    const nextDisabled = this.isPageOrderNav() ? !this.hasNextPageOrderPage() : !this.hasNextMammoPage();
    const vpGridCols = trimMode ? (Math.round(100 / parseFloat(stateWidth)) || 2) : undefined;
    const vpWrapperStyle = trimMode
      ? { display: 'grid', gridTemplateColumns: `repeat(${vpGridCols}, 1fr)`, alignContent: 'start' }
      : { display: 'flex', flexWrap: 'wrap', alignContent: 'flex-start' };

    return !Object.entries(series).length ? (
      <Redirect to={`/${redirect}`} />
    ) : (
      <React.Fragment>
        <RightsideBar
          showAimEditor={showAimEditor}
          selectedAim={selectedAim}
          onCancel={this.closeAimEditor}
          hasSegmentation={hasSegmentation}
          activeLabelMapIndex={activeLabelMapIndex}
          updateProgress={updateProgress}
          updateTreeDataOnSave={updateTreeDataOnSave}
          setAimDirty={this.setDirtyFlag}
          saveData={this.props.saveData}
          savedData={this.props.savedData}
        >
          <ToolMenu
            onSwitchView={this.props.onSwitchView}
            onInvertClick={this.formInvertMap}
            onFuseUnfuse={this.getFuseUnfuseState}
            onFuseNewImage={this.newImageFuse}
            onOpenSeries={this.props.openSeries}
            openNextWLStudy={this.openNextWLStudy}
            onReorder={() => this.setState({ showReorderModal: true })}
            onSaveState={this.handleSaveState}
            onShare={this.shareStudy}
            sharing={this.state.sharing}
          >
            <div className="mammo-toolbar-group">
              <div className="mammo-toolbar-separator" />
              <div
                className={"toolbarSectionButton" + (prevDisabled ? " toolbarSectionButton--disabled" : "")}
                onClick={prevDisabled ? undefined : (this.isPageOrderNav() ? this.handlePageOrderPrev : this.handleMammoPrev)}
                title="Load previous series group"
              >
                <div className="toolContainer"><FaChevronLeft /></div>
                <div className="buttonLabel"><span>Prev</span></div>
              </div>
              <div className="toolbarSectionButton mammo-page-indicator" title="Current page / total pages">
                <div className="toolContainer">{pageInfo.current}/{pageInfo.total}</div>
                <div className="buttonLabel"><span>Page</span></div>
              </div>
              <div
                className={"toolbarSectionButton" + (nextDisabled ? " toolbarSectionButton--disabled" : "")}
                onClick={nextDisabled ? undefined : (this.isPageOrderNav() ? this.handlePageOrderNext : this.handleMammoNext)}
                title="Load next series group"
              >
                <div className="toolContainer"><FaChevronRight /></div>
                <div className="buttonLabel"><span>Next</span></div>
              </div>
              <div
                className={(this.state.mammoExpanded || this.state.hiding) ? "toolbarSectionButton_Active" : "toolbarSectionButton"}
                onClick={this.handleMammoExpand}
                title={(this.state.mammoExpanded || this.state.hiding) ? "Restore standard layout" : "Expand viewport(s)"}
              >
                <div className="toolContainer"><MdOpenInFull /></div>
                <div className="buttonLabel"><span>{(this.state.mammoExpanded || this.state.hiding) ? "Restore" : "Expand"}</span></div>
              </div>
              <div
                className={
                  trimDisabled
                    ? "toolbarSectionButton toolbarSectionButton--disabled"
                    : this.state.trimMode ? "toolbarSectionButton_Active" : "toolbarSectionButton"
                }
                onClick={trimDisabled ? undefined : this.handleTrimMode}
                title={
                  trimDisabled
                    ? "Trim is unavailable for a single viewport"
                    : this.state.trimMode ? "Restore original viewport size" : "Trim black bars to fit image"
                }
              >
                <div className="toolContainer"><FaScissors /></div>
                <div className="buttonLabel"><span>{this.state.trimMode ? "Untrim" : "Trim"}</span></div>
              </div>
            </div>
          </ToolMenu>
          {this.state.isLoading && (
            <div style={{ marginTop: "30%", marginLeft: "50%" }}>
              <PropagateLoader
                color={"#7A8288"}
                loading={this.state.isLoading}
                margin={8}
              />
            </div>
          )}
          {!this.state.isLoading &&
            Object.entries(series).length &&
            <div style={vpWrapperStyle}>
            {data.map((data, i) => {
              const { hiddenPorts, expandedOrder, trimMode, trimmedDimensions } = this.state;
              const trimDim = trimMode && trimmedDimensions && trimmedDimensions[i];
              // In trim/grid mode, align paired viewports toward each other (no gap between them)
              const visualCol = trimMode
                ? (expandedOrder ? expandedOrder.indexOf(i) : i) % vpGridCols
                : -1;
              const justifySelf = visualCol >= 0 ? (visualCol % 2 === 0 ? 'end' : 'start') : undefined;
              return (
                <div
                  ref={this.viewportRefs[i] || (this.viewportRefs[i] = React.createRef())}
                  className={
                    "viewportContainer" + (activePort == i ? " selected" : "")
                  }
                  key={i}
                  id={"viewportContainer" + i}
                  style={{
                    width: (trimDim && trimDim.width) ? trimDim.width : (trimMode ? '100%' : this.state.width),
                    height: (trimDim && trimDim.height) ? trimDim.height : this.state.height,
                    display: hiddenPorts.has(i) ? "none" : "inline-block",
                    order: expandedOrder ? expandedOrder.indexOf(i) : undefined,
                    justifySelf,
                  }}
                  onClick={(e) => this.handleViewportClick(e, i)}
                >
                  <div className={"row"}>
                    <div className={"column left"}>
                      <span
                        className={"dot"}
                        style={{ background: "#ED594A" }}
                        onClick={() => this.handleClose(i)}
                      >
                        <FaTimes />
                      </span>
                      <span
                        className={"dot"}
                        style={{ background: "#5AC05A" }}
                        onClick={() => this.hideShow(i)}
                      >
                        <FaExpandArrowsAlt />
                      </span>
                      {/* {series[i].worklistID && (<span
                        className={"dot"}
                        style={{ background: "orange"}}
                        onClick={() => this.openNextWLStudy(series[i].worklistID, series[i].studyUID)}
                      >
                        <FaArrowRight />
                      </span>)} */}
                    </div>
                    {/* <div className={"column middle"}>
                    <label>{series[i].seriesUID}</label>
                  </div> */}
                    <div
                      className={"column middle-right"}
                      style={{ paddingTop: "0px" }}
                    >
                      <div style={{ paddingTop: "10px" }}>
                        <Form inline className="slice-form">
                          <Form.Group className="slice-number">
                            <Form.Label
                              htmlFor="imageNum"
                              className="slice-label"
                              style={{ color: "white" }}
                            >
                              {"Image # "}
                            </Form.Label>
                            <Form.Control
                              type="number"
                              min="1"
                              value={ data && data.stack && data.stack.currentImageIdIndex ?  
                                  parseInt(data.stack.currentImageIdIndex) + 1 : 1
                              }
                              className={"slice-field"}
                              onChange={(event) =>
                                this.handleJumpChange(i, event)
                              }
                              style={{
                                width: "60px",
                                height: "10px",
                                opacity: 1,
                                display: "inline",
                              }}
                            />
                          </Form.Group>
                        </Form>
                      </div>
                      <div className={"series-dd"}>
                        <SeriesDropDown
                          style={{ lineHeight: "1" }}
                          serie={series[i]}
                          isAimEditorShowing={this.state.showAimEditor}
                          onCloseAimEditor={this.closeAimEditor}
                          onSelect={this.jumpToImage}
                          index={i}
                          height={this.state.height}
                        />
                      </div>
                    </div>
                    <div className={"column right"}>
                      <span
                        className={"dot"}
                        style={{ background: "#FDD800", float: "right" }}
                        onClick={() => {
                          this.setState({ showAimEditor: true });
                        }}
                      >
                        <FaPen />
                      </span>
                      {this.props.series && this.props.series[i] && (this.props.series[i].examType || this.props.series[i].modality)?.toUpperCase() === 'MG' && (
                        <span
                          className={"dot mammo-select-dot" + (this.state.selectedPorts.has(i) ? " mammo-select-dot--checked" : "")}
                          style={{ float: "right" }}
                          onClick={(e) => { e.stopPropagation(); this.handleMammoDotClick(i); }}
                          title={this.state.selectedPorts.has(i) ? "Deselect viewport" : "Select viewport for expand"}
                        >
                          {this.state.selectedPorts.has(i) ? <FaCheckSquare /> : <FaRegSquare />}
                        </span>
                      )}
                    </div>
                  </div>
                  {data.stack && data.stack.imageIds && <CornerstoneViewport
                    key={i}
                    imageIds={data.stack.imageIds}
                    imageIdIndex={data.stack.currentImageIdIndex ? parseInt(data.stack?.currentImageIdIndex) : 0}
                    viewportIndex={i}
                    tools={tools}
                    // CornerstoneViewport reads invert map from session storage
                    // shouldInvert={invertMap[i]}
                    eventListeners={[
                      {
                        target: "element",
                        eventName: "cornerstonetoolsmeasurementcompleted",
                        handler: this.measurementCompleted,
                      },
                      {
                        target: "element",
                        eventName: "cornerstonetoolsmeasurementmodified",
                        handler: this.measuremementModified,
                      },
                      {
                        target: "element",
                        eventName: "cornerstonetoolsmeasurementremoved",
                        handler: (e) => this.measurementRemoved(e, series[i].seriesUID),
                      },
                      {
                        target: "element",
                        eventName: "cornerstonenewimage",
                        handler: (e) => this.newImage(e, i)
                      },
                    ]}
                    setViewportActive={() => {
                      this.setActive(i);
                    }}
                    isStackPrefetchEnabled={this.isMGViewport(i) ? false : true}
                    style={{ height: "calc(100% - 26px)" }}
                    activeTool={activeTool}
                    showingPHI={this.props.showingPHI && mode === 'teaching'}
                    isOverlayVisible={!this.props.isAllOverlayHidden}
                    jumpToImage={() => this.jumpToImage(0, i)}
                  />}
                </div>
              );
            })}
            </div>}
          {/* <ContextMenu
            onAnnotate={this.onAnnotate}
            closeViewport={this.closeViewport}
          /> */}
        </RightsideBar>
        {this.state.showReorderModal && (() => {
          const active = this.props.series[this.props.activePort] || {};
          return (
            <SeriesOrderModal
              show
              onClose={() => this.setState({ showReorderModal: false })}
              onSaved={this.refreshAfterReorder}
              projectID={active.projectID}
              subjectUID={active.patientID}
              studyUID={active.studyUID}
              liveDisplayStates={this.buildLiveDisplayStateMap()}
              liveGridSeries={this.buildLiveGridSeries()}
            />
          );
        })()}
        {this.state.showSaveStatusWarning && (
          <div className="som-warn-modal" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)' }}>
            <div style={{ background: '#1a2035', border: '1px solid #2e3a50', borderRadius: '6px', padding: '24px', maxWidth: '420px', width: '90%', color: '#cdd3e0' }}>
              <div style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px' }}>⚠ Series Will Be Added to Significant Series</div>
              <p style={{ fontSize: '13px', marginBottom: '20px', lineHeight: 1.5 }}>
                Saving the current image status and layout will add one or more open series to your display order as significant series.
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  className="modal-button btn btn-secondary btn-sm"
                  onClick={() => this.setState({ showSaveStatusWarning: false, pendingSaveStatusData: null })}
                >
                  Cancel
                </button>
                <button
                  className="modal-button btn btn-secondary btn-sm"
                  onClick={() => this.executeSaveStatus(this.state.pendingSaveStatusData)}
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </React.Fragment>
    );
    // </div>
  }
}

export default withRouter(connect(mapStateToProps)(DisplayView));
