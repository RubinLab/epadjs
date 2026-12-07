import React from "react";
import { connect } from "react-redux";
import { withRouter } from "react-router-dom";
import PropTypes from "prop-types";
import { toast } from "react-toastify";
import ReactTooltip from "react-tooltip";
import Modal from "react-bootstrap/Modal";
import Button from "react-bootstrap/Button";
import {
  clearGrid,
  clearSelection,
  setSeriesData,
  setPageOrderSeries,
} from "./action";
import { openSeriesInDisplay } from "../common/openSeriesHelper";
import SelectionItem from "./containers/selectionItem";
import { FaRegCheckSquare } from "react-icons/fa";
import { getSeries, setSignificantSeries } from "../../services/seriesServices";
import { getTemplate } from "../../services/templateServices";
import { uploadAim } from "services/annotationServices";
import "./annotationsList.css";
import { extendWith } from "lodash";
import { TiEject } from "react-icons/ti";
import * as questionaire from "../aimEditor/parseClass";
import { getUserForAim } from "../aimEditor/Helpers";
import { decryptAndAdd } from "services/decryptUrlService";
import { getSingleStudy, deleteStudy } from "../../services/studyServices";
import { Aim, enumAimType } from "aimapi";
import { teachingFileTempUid, teachingFileTempCode } from "../../constants";
import { isSupportedModality } from "../../Utils/aid";
import { DISP_MODALITIES } from "../../constants";
import { getTools, getPluginsForProject, triggerPlugin } from "../../services/pluginServices";

class selectSerieModal extends React.Component {
  // _isMounted = false;
  constructor(props) {
    super(props);
    this.state = {
      selectionType: "",
      selectionArr: [],
      // seriesList: [],
      selectedToDisplay: {},
      limit: 0,
      list: [],
      isButtonDisabled: false,
      comment: "",
      runAI: false,
      selectedModel: "",
      selectedAISeries: [],
      aiModels: [],
    };
    this.maxPort = parseInt(sessionStorage.getItem("maxPort"));
    this.mode = sessionStorage.getItem("mode");
    this.wadoUrl = sessionStorage.getItem("wadoUrl");
    this.seriesCallSent = null;
  }

  //get the serie list
  componentDidMount = async () => {
    if (this.props.worklistID && this.mode === "teaching") this.props.dispatch(clearGrid()); 
    let selectionType = "";
    let { selectedStudies, selectedSeries, selectedAnnotations } = this.props;
    selectedStudies = Object.values(selectedStudies);
    selectedSeries = Object.values(selectedSeries);
    selectedAnnotations = Object.values(selectedAnnotations);
    if (selectedStudies.length > 0) {
      selectionType = "study";
    } else if (selectedSeries.length > 0) {
      selectionType = "series";
    } else {
      selectionType = "aim";
    }
    this.setState({ selectionType });

    // For mammogram studies, allow up to 8 significant series.
    this.setPreSelecteds();
    const limit = this.updateLimit();
    this.setState({ limit });

    // teaching file save related
    const { isTeachingFile } = this.props;
    if (isTeachingFile) this.maxPort = 8;
    if (isTeachingFile) {
      const element = document.getElementById("questionaire");
      const speciality = document.getElementById("speciality");
      const anatomy = document.getElementById("anatomy");
      const diagnosis = document.getElementById("diagnosis");

      this.semanticAnswers = new questionaire.AimEditor(
        element,
        // this.validateForm,
        this.renderButtons,
        "",
        {},
        null,
        true, // is teachinng flag
        { speciality, anatomy, diagnosis }, // the new div which holds only teaching components for aim editor
        "#ccc"
      );
      const { data: templates } = await getTemplate(teachingFileTempUid);
      this.semanticAnswers.loadTemplates({
        default: teachingFileTempCode,
        all: [templates],
      });
      this.semanticAnswers.createViewerWindow();
      this.props.completeLoading();

      // AI feature paused for this release — skip loading plugins/models.
      // The Run AI checkbox is disabled, so these results are never used and
      // the calls only fail/hang on servers without plugins configured.
      // this.fetchAIModels();
    } // end teaching file related part
  };

  componentWillUnmount = () => {
    this._isMounted = false;
  };

  // These two empty functions are necessary for aim editor
  renderButtons = () => {};
  validateForm = () => {};

  getSerieListData = async (projectID, patientID, studyUID) => {
    const { seriesData } = this.props;
    try {
      const dataExists =
        seriesData[projectID] &&
        seriesData[projectID][patientID] &&
        seriesData[projectID][patientID][studyUID] &&
        seriesData[projectID][patientID][studyUID].list;
      if (!dataExists && this.seriesCallSent !== studyUID) {
        const { data: series } = await getSeries(
          projectID,
          patientID,
          studyUID, 
          false,
          'select series, data collecting !dataExists'
        );
        this.seriesCallSent = studyUID;
        this.props.dispatch(
          setSeriesData(projectID, patientID, studyUID, series, true)
        );
        return series;
      } else return seriesData[projectID][patientID][studyUID].list;
    } catch (err) {
      console.error(err);
    }
  };

  componentDidUpdate = (prevProps) => {
    const { openSeries, seriesPassed } = this.props;
    if (openSeries.length !== prevProps.openSeries.length) {
      let limit = this.updateLimit();
      this.setState({ limit });
    }
    if (seriesPassed.length !== prevProps.seriesPassed.length) {
      this.setPreSelecteds();
    }
  };

  updateLimit = () => {
    let selectCount = 0;
    const { openSeries } = this.props;
    const { selectedToDisplay } = this.state;
    selectCount = Object.keys(selectedToDisplay).length;
    return openSeries.length + selectCount;
  };

  selectToDisplay = (serieUID) => {
    let newSelections = { ...this.state.selectedToDisplay };
    if (newSelections[serieUID]) delete newSelections[serieUID];
    else newSelections[serieUID] = true;
    this.setState({ selectedToDisplay: { ...newSelections } }, () => {
      let limit = this.updateLimit();
      this.setState({ limit });
    });
  };

  findSerieFromSeries = (serieUID, seriesArray) => {
    for (let i = 0; i < seriesArray.length; i++) {
      if (serieUID === seriesArray[i].seriesUID) return seriesArray[i];
    }
  };

  saveSignificantSeries = async (series) => {
    const { selectedToDisplay } = this.state;
    let significantSeries = [];
    let globalOrder = 1;
    // Split teaching-file significant series into pages of displayMaxPort so the
    // display view can open page 1 and paginate the rest via PREV/NEXT.
    const displayMaxPort = parseInt(sessionStorage.getItem("maxPort")) || 4;
    let significanceSet = series.some((serie) => serie.significanceOrder > 0);
    const seriesInDetail = [];
    for (let key of Object.keys(selectedToDisplay)) {
      const ser = series.filter(el => el.seriesUID === key);
      const seriesDescription = ser.length > 0 ? ser[0].seriesDescription : null;
      if (!significanceSet && this.mode === "teaching") {
        const pageOrder = Math.ceil(globalOrder / displayMaxPort);
        const slotOrder = ((globalOrder - 1) % displayMaxPort) + 1;
        significantSeries.push({
          seriesUID: key,
          significanceOrder: slotOrder,
          pageOrder,
          seriesDescription
        });
        globalOrder++;
      } else {
        seriesInDetail.push(ser[0]);
      }
    }
    const { projectID, patientID, studyUID, subjectID } = series[0];
    const subID = patientID ? patientID : subjectID;

    if (!significanceSet && this.mode === "teaching") {
       const { data: res } = await setSignificantSeries(projectID, subID, studyUID, significantSeries);
       return res;
    } 
    return seriesInDetail;
  };

  getExistingSeriesData = (serie) => {
    const { projectID, patientID, studyUID } = serie;
    const {seriesData} = this.props;
    const dataExists =
        seriesData[projectID] &&
        seriesData[projectID][patientID] &&
        seriesData[projectID][patientID][studyUID] &&
        seriesData[projectID][patientID][studyUID].list;

    const existingData = dataExists
      ? seriesData[projectID][patientID][studyUID].list
      : null;
    return existingData;
  }

  displaySelection = async (aimID) => {
    let studies = Object.values(this.props.seriesPassed);
    let series = [];
    studies.forEach((arr) => { series = series.concat(arr); });
    const seriesArr = await this.saveSignificantSeries(series);

    // Only open the first page of significant series (up to maxPort).
    // Additional pages are navigated via PREV/NEXT in the display view.
    const viewportLimit = parseInt(sessionStorage.getItem('maxPort')) || 4;
    const pageOneArr = seriesArr
      .filter(el => el.pageOrder == null || el.pageOrder === 1)
      .slice(0, viewportLimit);

    // Populate Redux pageOrderSeries so PREV/NEXT in the display view can
    // paginate the remaining series (page 2+). The API response carries only
    // minimal fields, so merge each entry with its full record from `series`
    // (which has projectID/patientID/studyUID/etc. needed by addToGrid).
    const hasMultiplePages = seriesArr.some(el => el.pageOrder != null && el.pageOrder > 1);
    if (hasMultiplePages) {
      const enrichedPageOrderSeries = seriesArr.map(el => {
        const full = this.findSerieFromSeries(el.seriesUID, series) || {};
        return { ...full, ...el };
      });
      this.props.dispatch(setPageOrderSeries(enrichedPageOrderSeries));
    }

    // Resolve each series and embed the effective aimID so the helper can use it.
    const resolvedSeries = pageOneArr.map(el => {
      const serie = this.findSerieFromSeries(el.seriesUID, series);
      return {
        ...serie,
        aimID: this.state.selectionType === "aim" ? serie.aimID : (aimID || null),
      };
    });

    openSeriesInDisplay({
      dispatch: this.props.dispatch,
      navigate: () => {
        this.props.history.push("/display");
        this.handleCancel(true);
      },
      openSeries: this.props.openSeries,
      series: resolvedSeries,
      worklistID: this.props.worklistID,
      existingData: serie => this.getExistingSeriesData(serie),
    });
  };

  groupUnderPatient = (objArr) => {
    let groupedObj = {};
    for (let item of objArr) {
      groupedObj[item.patientID] = item;
    }
    return groupedObj;
  };

  handleCancel = async (resetState) => {
    this.setState({
      selectionType: "",
      selectionArr: [],
      seriesList: [],
      selectedToDisplay: [],
      limit: 0,
      isButtonDisabled: false,
    });
    // this.props.dispatch(clearSelection());
    this.props.onCancel();
    try {
      if (this.mode === "teaching" && this.props.decrArgs && !resetState) {
        const { projectID, patientID, studyUID } = this.props.decrArgs;
        await deleteStudy({ projectID, patientID, studyUID }, "?all=true");
        this.setState({ isButtonDisabled: false });
        if (this.props.forceUpdatePage) this.props.forceUpdatePage();
      }
    } catch (err) {
      console.error(err);
    }
  };

  setPreSelecteds = () => {
    const { seriesPassed, openSeries } = this.props;
    let selectedToDisplay = {};
    let selectedCount = 0;
    let series = Object.values(seriesPassed);
    let count = 0;

    // If any series carry pageOrder, only pre-select page 1 series.
    const allSeries = series.flat();
    const hasPageOrder = allSeries.some(s => s.pageOrder != null);

    for (let i = 0; i < series.length; i++) {
      for (let k = 0; k < series[i].length; k++) {
        if (openSeries.length + selectedCount >= this.maxPort) {
          this.setState({ selectedToDisplay }, () => {
            this.setState({ limit: this.updateLimit() });
          });
          return;
        }
        const s = series[i][k];
        const isPageOneOrLegacy = !hasPageOrder || s.pageOrder === 1;
        if (s.significanceOrder && !this.isSerieOpen(s.seriesUID) && isPageOneOrLegacy) {
          selectedToDisplay[s.seriesUID] = true;
          selectedCount++;
        }
      }
      count += series[i].length;
    }
    this.setState({ selectedToDisplay }, () => {
      this.setState({ limit: this.updateLimit() });
    });
  };

  isSerieOpen = (serieUID) => {
    const { openSeries, studyName } = this.props;
    let openSeriesUIDList = [];
    openSeries.forEach((port) => {
      openSeriesUIDList.push(port.seriesUID);
    });
    return openSeriesUIDList.includes(serieUID);
  };

  getTitle = (serie) => {
    const { studyName, selectedStudies } = this.props;
    let title = studyName
      ? studyName
      : serie.bodyPart || serie.studyDescription;
    if (!title) {
      if (selectedStudies[serie.studyUID]) {
        title = selectedStudies[serie.studyUID].studyDescription;
      }
    }
    title = !title ? "Unnamed Study" : title;
    return title;
  };

  renderSelection = () => {
    const { seriesPassed } = this.props;
    const { selectedToDisplay, limit } = this.state;
    let selectionList = [];
    let item;

    let series = Array.isArray(seriesPassed)
      ? seriesPassed
      : Object.values(seriesPassed);
    let keys = Object.keys(seriesPassed);
    let count = 0;
    let significantExplanation = false; //Explanations at the bottom of the modal

    // filter the series according to displayable modalities
    for (let i = 0; i < series.length; i++) {
      series[i] = series[i].filter(isSupportedModality);
    }

    for (let i = 0; i < series.length; i++) {
      let innerList = [];

      for (let k = 0; k < series[i].length; k++) {
        const { seriesUID } = series[i][k];
        let isSignificant = false;
        let alreadyOpen = this.isSerieOpen(seriesUID);
        let disabled = !selectedToDisplay[seriesUID] && limit >= this.maxPort;
        let seriesNo = series[i][k].seriesNo || "";
        let desc = series[i][k].seriesDescription;
        let description = desc ? desc : !desc && series[i][k].significanceOrder ? `Sig Series ${series[i][k].significanceOrder}` :  "Unnamed Series";
        const modality = series[i][k].examType || series[i][k].modality;
        const modalityLabel = modality ? ` [${modality.toUpperCase()}]` : "";
        desc = `${seriesNo} - ${description}${modalityLabel}`;
        if (series[i][k].significanceOrder) {
          desc = desc + " (S)";
          isSignificant = true;
          significantExplanation = true;
        }
        item = alreadyOpen ? (
          <div>
            <div key={k + "_" + seriesUID} className="alreadyOpen-disabled">
              <FaRegCheckSquare
                data-tip
                data-for={"alreadyOpenSeries"}
                style={{ marginRight: "0.4rem" }}
              />
              <div className="selectionItem-text">{desc}</div>
            </div>
            <ReactTooltip
              id="alreadyOpenSeries"
              place="right"
              type="info"
              delayShow={100}
              clickable={false}
            >
              <span>{"Already Open"}</span>
            </ReactTooltip>
          </div>
        ) : (
          <SelectionItem
            desc={desc}
            onChange={() => this.selectToDisplay(seriesUID)}
            index={count + k}
            disabled={disabled}
            key={k + "_" + seriesUID}
            isChecked={selectedToDisplay[seriesUID] || false}
            isSignificant={isSignificant}
          />
        );
        innerList.push(item);
      }
      selectionList.push(
        <div key={`sl-list-${keys[i]}`}>
          {this.mode !== "teaching" && (
            <div className="serieSelection-title">
              {this.getTitle(series[i][0])}
            </div>
          )}
          {this.mode === "teaching" && <p></p>}
          <div>{innerList}</div>
        </div>
      );
      count += series[i].length;
    }
    if (significantExplanation)
      selectionList.push(
        <div key={`explanation-sig`} className={"significant-series"}>
          <br />
          (S): Significant series
        </div>
      );
    return selectionList;
  };

  saveTeachingFile = async () => {
    this.setState({ isButtonDisabled: true });
    const selectedSeries = Object.keys(this.state.selectedToDisplay);
    if (selectedSeries.length === 0) {
      const result = window.confirm("Please select at least one series!");

      if (result || !result) this.setState({ isButtonDisabled: false });

      return -1;
    }
    const { encrUrlArgs, decrArgs } = this.props;
    const { projectID, patientID, studyUID } = decrArgs;
    let updatedAimId, trackingUId; //should be undefined for creating new aim
    if (!encrUrlArgs) {
      console.error(
        "Error saving teaching file. No encrypted argument present"
      );
      return;
    }

    const requiredCount = this.semanticAnswers.checkFormSaveReady({ isTeachingModal: true });
    if (requiredCount > 0) {
      window.alert("Please fill all required fields before saving.");
      this.setState({ isButtonDisabled: false });
      return -1;
    }

    await decryptAndAdd(encrUrlArgs);
    this.semanticAnswers.aimComment = this.state.comment;
    const answers = this.semanticAnswers.saveAim();
    answers.name.value = "Teaching File";
    const { data: study } = await getSingleStudy(studyUID);
    let examTypes;
    ({ examTypes } = study);
    if (examTypes?.length === 1 && examTypes[0].includes("\\")) {
      examTypes = examTypes[0].split("\\");
    }
    study.examTypes = examTypes.filter((type) =>
      DISP_MODALITIES.includes(type)
    );
    study.birthdate = study.birthdate.split("-").join("");
    study.insertDate = study.insertDate.split("-").join("");
    study.studyDate = study.studyDate.split("-").join("");
    const aimData = { study, answers, user: getUserForAim() };
    const aim = new Aim(
      aimData,
      enumAimType.studyAnnotation,
      updatedAimId,
      trackingUId
    );
    const { root: result } = aim.uniqueIdentifier;
    const aimJson = aim.getAim();
    let aimSaved = JSON.parse(aimJson);
    const isUpdate = false;

    return uploadAim(aimSaved, projectID, isUpdate)
      .then(async () => {
        toast.success("Teaching File succesfully saved.", {
          position: "top-right",
          autoClose: 5000,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
          draggable: true,
        });
        let studies = Object.values(this.props.seriesPassed);
        let series = [];
        studies.forEach((arr) => {
          series = series.concat(arr);
        });
        await this.saveSignificantSeries(series);
        window.dispatchEvent(new Event("refreshProjects"));
        // to prevent concatanating the annotation list pass afterDelete parameter true
        this.props.onSave(this.props.searchTableIndex, true);
        this.setState({ isButtonDisabled: false });
        return result;
      })
      .catch((error) => {
        deleteStudy({ projectID, patientID, studyUID }, "?all=true")
          .then(() => {
            if (this.props.forceUpdatePage) this.props.forceUpdatePage();
          })
          .catch((err) => console.error(err));
        alert(
          "Teaching file couldn't be saved! More information about the error can be found in the logs."
        );
        console.error(error);
        this.setState({ isButtonDisabled: false });
      });
  };

  saveTeachingFileAndDisplay = async () => {
    let result = await this.saveTeachingFile();
    if (result === -1) return;

    this.displaySelection(result);
  };

  saveTeachingFileAndRunAI = async () => {
    const { selectedModel, selectedAISeries } = this.state;
    const significantSeries = Object.keys(this.state.selectedToDisplay);
    if (significantSeries.length === 0) {
      window.alert(
        "Please select at least one series using the checkboxes. The checked series will be saved as the significant series of this Teaching File."
      );
      return;
    }
    let result = await this.saveTeachingFile();
    if (result === -1) return;

    if (selectedModel && selectedAISeries.length > 0) {
      const { projectID, patientID, studyUID } = this.props.decrArgs;
      const seriesUIDs = selectedAISeries.map((s) => s.uid);
      try {
        await triggerPlugin({
          projectID,
          subjectID: patientID,
          studyUID,
          pluginID: selectedModel,
          seriesUIDs,
        });
        toast.success("AI model triggered successfully.", {
          position: "top-right",
          autoClose: 3000,
          hideProgressBar: false,
          closeOnClick: true,
        });
      } catch (err) {
        console.error("[TF Modal] triggerPlugin failed:", err);
        toast.error("Failed to trigger AI model.", {
          position: "top-right",
          autoClose: 4000,
          hideProgressBar: false,
          closeOnClick: true,
        });
      }
    }

    this.displaySelection(result);
  };

  fetchAIModels = async () => {
    const projectID = this.props.decrArgs?.projectID;

    try {
      const { data: allTools } = await getTools();
      console.log("[TF Modal] getTools() response:", allTools);
    } catch (err) {
      console.error("[TF Modal] getTools() failed:", err);
    }

    if (projectID) {
      try {
        const { data: projectPlugins } = await getPluginsForProject(projectID);
        console.log("[TF Modal] getPluginsForProject() response:", projectPlugins);
        const models = (projectPlugins?.projectplugin || []).map((p) => ({
          id: p.plugin_id,
          name: p.name,
        }));
        console.log("[TF Modal] parsed models for dropdown:", models);
        if (models.length > 0) this.setState({ aiModels: models });
      } catch (err) {
        console.error("[TF Modal] getPluginsForProject() failed:", err);
      }
    } else {
      console.warn("[TF Modal] no projectID available, skipping getPluginsForProject");
    }
  };

  getSeriesOptions = () => {
    const { seriesPassed } = this.props;
    console.log(' ---> seriesPassed');
    console.log(seriesPassed);
    const allSeries = Array.isArray(seriesPassed)
      ? seriesPassed.flat()
      : Object.values(seriesPassed).flat();
    return allSeries
      .filter(isSupportedModality)
      .map((s) => {
        const modality = s.examType || s.modality;
        const desc = s.seriesDescription || `Sig Series ${s.significanceOrder}` || "Unnamed Series";
        const label = `${s.seriesNo || ""} - ${desc}${modality ? ` [${modality.toUpperCase()}]` : ""}`;
        return { uid: s.seriesUID, label };
      });
  };

  addAISeries = (uid) => {
    if (!uid) return;
    const options = this.getSeriesOptions();
    const series = options.find((s) => s.uid === uid);
    if (!series) return;
    if (this.state.selectedAISeries.find((s) => s.uid === uid)) return;
    this.setState((prev) => ({ selectedAISeries: [...prev.selectedAISeries, series] }));
  };

  removeAISeries = (uid) => {
    this.setState((prev) => ({
      selectedAISeries: prev.selectedAISeries.filter((s) => s.uid !== uid),
    }));
  };

  closeAllSeries = () => {
    this.props.dispatch(clearGrid());
    sessionStorage.removeItem("wwwc");
    const imgStatus = new Array(this.maxPort);
    sessionStorage.setItem("imgStatus", JSON.stringify(imgStatus));
    sessionStorage.removeItem("invertMap");
  }

  render = () => {
    const { openSeries, isTeachingFile } = this.props;
    const title = isTeachingFile
      ? "Create STELLA Teaching File"
      : "Series Selection Window";
    const selections = Object.keys(this.state.selectedToDisplay);
    const list = this.renderSelection();
    return (
      <Modal.Dialog id="series-modal" className="series-modal">
        <Modal.Header className="select-serie-header">
          <Modal.Title className="select-serie-title">{title}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="select-serie-body">
          {isTeachingFile && (
            <>
              <div id="stella-beta-warning">
              Enter narrative or report for the case and add optional metadata using dropdown menus
              </div>
              <div id="questionaire" className="tf-form-layout">
                <div id="narrative" className="tf-narrative-col">
                  <div className="tf-narrative-label">Narrative</div>
                  <textarea
                    className="tf-narrative-textarea"
                    value={this.state.comment}
                    onChange={(e) => this.setState({ comment: e.target.value })}
                    placeholder="Optional narrative / comments"
                  />
                </div>
                <div className="tf-dropdowns-col">
                  <div id="anatomy"></div>
                  <div id="diagnosis"></div>
                  <div id="speciality"></div>
                </div>
              </div>
            </>
          )}
          <br />
          {isTeachingFile ? (
            <div className="tf-bottom-split">
              <div className="tf-series-panel">
                <div className={"max-series"}>
                  Please select up to {this.maxPort} series to display:
                </div>
                {openSeries.length > 0 && (
                  <div>
                    <span style={{padding: '6px'}}>{`${openSeries.length} viewport${openSeries.length > 1 ? 's' : ''} in use - close some or all to open new series.`}</span>
                    <br />
                    <button
                      style={{marginLeft: '4px'}}
                      size="lg"
                      className="selectSerie-clearButton"
                      onClick={this.closeAllSeries}
                    >
                      X - Close all series
                    </button>
                  </div>
                )}
                {this.state.limit > this.maxPort && !openSeries.length && (
                  <div>Please select only {this.maxPort} series to open!</div>
                )}
                <div style={{ paddingLeft: "0.5em", maxHeight: "400px", overflowY: "auto" }}>
                  {list}
                </div>
              </div>
              <div className="tf-ai-panel">
                <div className="tf-ai-panel-header">AI Options</div>
                <div className="tf-ai-panel-body">
                  <label
                    className="tf-run-ai-label"
                    data-tip
                    data-for="runAIComingSoon"
                    style={{ cursor: "not-allowed", opacity: 0.6 }}
                  >
                    <input
                      type="checkbox"
                      checked={false}
                      disabled
                      readOnly
                      style={{ marginRight: "0.5rem", cursor: "not-allowed" }}
                    />
                    Run AI
                  </label>
                  <ReactTooltip
                    id="runAIComingSoon"
                    place="right"
                    type="info"
                    delayShow={100}
                    clickable={false}
                  >
                    <span>{"Coming Soon"}</span>
                  </ReactTooltip>
                  {this.state.runAI && (
                    <div className="tf-ai-collapsible">
                      <label className="tf-label">Select Model</label>
                      <select
                        className="tf-model-select"
                        value={this.state.selectedModel}
                        onChange={(e) => this.setState({ selectedModel: e.target.value })}
                      >
                        <option value="">-- Select --</option>
                        {this.state.aiModels.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <label className="tf-label" style={{ marginTop: "0.4rem" }}>Select Series for AI</label>
                      <select
                        className="tf-model-select"
                        value=""
                        onChange={(e) => this.addAISeries(e.target.value)}
                      >
                        <option value="">-- Add series --</option>
                        {this.getSeriesOptions()
                          .filter((s) => !this.state.selectedAISeries.find((sel) => sel.uid === s.uid))
                          .map((s) => (
                            <option key={s.uid} value={s.uid}>{s.label}</option>
                          ))}
                      </select>
                      {this.state.selectedAISeries.length > 0 && (
                        <div className="tf-ai-series-list">
                          {this.state.selectedAISeries.map((s) => (
                            <div key={s.uid} className="tf-ai-series-tag">
                              <span className="tf-ai-series-tag-label">{s.label}</span>
                              <button
                                className="tf-ai-series-tag-remove"
                                onClick={() => this.removeAISeries(s.uid)}
                                title="Remove"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <Button
                        className={"modal-button"}
                        variant="secondary"
                        size="sm"
                        onClick={() => this.saveTeachingFileAndRunAI()}
                        disabled={this.state.isButtonDisabled}
                      >
                        Save TF, Open Case and Run AI
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className={"max-series"}>
                Please select up to {this.maxPort} series to display:
              </div>
              {openSeries.length > 0 && (
                <div>
                  <span style={{padding: '6px'}}>{`${openSeries.length} viewport${openSeries.length > 1 ? 's' : ''} in use - close some or all to open new series.`}</span>
                  <br />
                  <button
                    style={{marginLeft: '4px'}}
                    size="lg"
                    className="selectSerie-clearButton"
                    onClick={this.closeAllSeries}
                  >
                    X - Close all series
                  </button>
                </div>
              )}
              {this.state.limit > this.maxPort && !openSeries.length && (
                <div>Please select only {this.maxPort} series to open!</div>
              )}
              <div
                style={{
                  paddingLeft: "0.5em",
                  maxHeight: "500px",
                  overflowY: "auto",
                }}
              >
                {list}
              </div>
            </>
          )}
        </Modal.Body>
        <Modal.Footer className="select-serie-footer">
          {isTeachingFile && (
            <div>
              <Button
                className={"modal-button"}
                variant="secondary"
                size="sm"
                onClick={async () => {
                  if ((await this.saveTeachingFile()) !== -1) {
                    this.handleCancel(true);
                    this.props.onSave();
                  }
                }}
                disabled={this.state.isButtonDisabled}
              >
                Save Teaching File
              </Button>
              <Button
                className={"modal-button"}
                variant="secondary"
                size="sm"
                onClick={() => this.saveTeachingFileAndDisplay()}
                disabled={this.state.isButtonDisabled}
              >
                Save Teaching File & Display
              </Button>
              <Button
                className={"modal-button"}
                variant="secondary"
                size="sm"
                onClick={this.handleCancel}
              >
                No New TF - Just Open Stella
              </Button>
            </div>
          )}
          {!isTeachingFile && (
            <div>
              <Button
                className={"modal-button"}
                variant="secondary"
                size="sm"
                onClick={() => this.displaySelection()}
                disabled={!selections.length}
              >
                Display selection
              </Button>
              <Button
                className={"modal-button"}
                variant="secondary"
                size="sm"
                onClick={this.handleCancel}
              >
                Cancel
              </Button>
            </div>
          )}
        </Modal.Footer>
      </Modal.Dialog>
    );
  };
}

const mapStateToProps = (state) => {
  return {
    selectedStudies: state.annotationsListReducer.selectedStudies,
    selectedSeries: state.annotationsListReducer.selectedSeries,
    selectedAnnotations: state.annotationsListReducer.selectedAnnotations,
    patients: state.annotationsListReducer.patients,
    openSeries: state.annotationsListReducer.openSeries,
    activePort: state.annotationsListReducer.activePort,
    seriesData: state.annotationsListReducer.seriesData,
    searchTableIndex: state.annotationsListReducer.searchTableIndex,
  };
};

export default withRouter(connect(mapStateToProps)(selectSerieModal));
