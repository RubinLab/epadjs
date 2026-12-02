import React from "react";
import { connect } from "react-redux";
import PropagateLoader from "react-spinners/PropagateLoader";
import ReactTable from "react-table-v6";
import treeTableHOC from "react-table-v6/lib/hoc/treeTable";
import _ from "lodash";
import { Button } from "react-bootstrap";
import WarningModal from "../common/warningModal";
import { getSeries } from "../../services/seriesServices";
import { getStudies } from "../../services/projectServices";
import ColumnSelect from "./ColumnSelect.jsx";
import StudyTable from "./StudyTable";
import SelectSerieModal from "../annotationsList/selectSerieModal";
import SeriesTable from "./SeriesTable";
import { isSupportedModality } from "../../Utils/aid.js";
import {
  clearSelection,
  setSeriesData,
  setLastLocation,
  setMammogramSeries,
  clearMammogramSeries,
  setPageOrderSeries,
  clearPageOrderSeries,
} from "../annotationsList/action";
import { openSeriesInDisplay, isMammogramStudy, getSignificanceOrderedSeries } from "../common/openSeriesHelper";
import "react-table-v6/react-table.css";
// import "../annotationSearch/annotationSearch.css";
// import "./flexView.css";

const TreeTable = treeTableHOC(ReactTable);
let mode;
let maxPort;
let seriesCallSent;

class FlexView extends React.Component {
  mode = sessionStorage.getItem("mode");
  maxPort = sessionStorage.getItem("maxPort");
  seriesCallSent = null;
  state = {
    columns: [],
    order:
      mode === "teaching" ? [1, 8, 16, 4, 6, 9, 13, 3] : [1, 4, 0, 10, 11, 6],
    expanded: {},
    seriesTableOpen: false,
    series: [],
    showWarning: false,
    loading: false
  };

  studyColumns = [
    "Exam",
    "Patient Name",
    "PatientID",
    "Sex",
    "Description",
    // "Insert Date",
    "Study Date",
    "Study Time",
    "Study UID",
    "# of Aims",
    "# Of Img",
    "# Of Series",
    "Created Time",
    "Birth Date",
    "Project ID",
    "Referring Physician Name",
    `Study Accession Number`,
    "Study ID",
  ];

  mountEvents = () => {
    let headers = Array.prototype.slice.call(
      document.querySelectorAll(".rt-th.rt-resizable-header")
    );
    headers.forEach((header, i) => {
      header.setAttribute("draggable", true);
      header.ondrag = (e) => e.stopPropagation();
      header.ondragend = (e) => e.stopPropagation();
      header.ondragover = (e) => e.preventDefault();

      header.ondragstart = (e) => {
        e.stopPropagation();
        this.draggedCol = i;
        // Firefox needs this to get draggin workin
        // See https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API/Drag_operations
        e.dataTransfer.setData("text", "fix firefox dragevents");
      };

      header.ondrop = async (e) => {
        e.preventDefault();
        // Remove item from array and stick it in a new position.

        let newOrder = [...this.state.order];
        newOrder.splice(i, 0, newOrder.splice(this.draggedCol, 1)[0]);
        await this.setState({ order: newOrder });
        this.defineColumns();
        this.mountEvents();
      };
    });
  };

  displaySeries = async (projectID, patientID, studyUID) => {
    const { seriesData } = this.props;
    let series;
    const dataExists =
      seriesData[projectID] &&
      seriesData[projectID][patientID] &&
      seriesData[projectID][patientID][studyUID] &&
      seriesData[projectID][patientID][studyUID].list;

    const existingData = dataExists
      ? seriesData[projectID][patientID][studyUID].list
      : null;
 
    try {
      this.props.dispatch(clearPageOrderSeries());
      this.props.dispatch(clearMammogramSeries());
      if (!dataExists && seriesCallSent !== studyUID) {
        this.setState({ loading: true });
        ({ data: series } = await getSeries(projectID, patientID, studyUID, false));
        if (!series || series.length === 0) {
          ({ data: series } = await getSeries(projectID, patientID, studyUID, true));
        }
        this.setState({ loading: false });
        seriesCallSent = studyUID;
        this.props.dispatch(
          setSeriesData(projectID, patientID, studyUID, series, true)
        );
      } else { 
        series = seriesData[projectID]?.[patientID]?.[studyUID]?.list;
      }
    } catch (err) {
      console.log("Error => getting series of the study", err);
    }
    series = series.filter(isSupportedModality);
    if (series.length === 0) {
      this.setState({ showWarning: true });
      return;
    }

    // Mirror the open decision tree used by the annotation table and worklist so
    // the same study (esp. MG / significant studies) opens the same series here.
    const significant = series.filter(s => s.significanceOrder != null);
    const hasPageOrder = significant.length > 0 && significant.some(s => s.pageOrder != null);

    // Case 1: significant series with pageOrder — open page 1, paginate via NEXT/PREV.
    if (significant.length > 0 && hasPageOrder) {
      this.props.dispatch(setPageOrderSeries(significant));
      const pageOne = significant
        .filter(s => s.pageOrder === 1)
        .sort((a, b) => (a.significanceOrder || 0) - (b.significanceOrder || 0));
      openSeriesInDisplay({
        dispatch: this.props.dispatch,
        navigate: () => this.props.history.push("/display"),
        openSeries: this.props.openSeries,
        series: pageOne.length > 0 ? pageOne : significant.slice(0, parseInt(this.maxPort)),
        existingData: series,
      });
      return;
    }

    // No pageOrder: show only the significant series in significance order on a
    // single page (Prev/Next disabled). Covers both newer data (significanceOrder
    // inline) and legacy teaching files (significance only on the endpoint).
    const orderedFallback = await getSignificanceOrderedSeries(series, { projectID, patientID, studyUID });
    if (orderedFallback.length > 0) {
      this.props.dispatch(clearMammogramSeries());
      openSeriesInDisplay({
        dispatch: this.props.dispatch,
        navigate: () => this.props.history.push("/display"),
        openSeries: this.props.openSeries,
        series: orderedFallback,
        existingData: series,
        onGridFull: pending => this.setState({ showSeriesTable: true, series: pending }),
      });
      return;
    }

    // Genuine mammogram viewing (no significant series): first page in acquisition
    // order; remaining series paginate via NEXT.
    if (isMammogramStudy(series)) {
      this.props.dispatch(setMammogramSeries(series, studyUID));
      const toDisplay = series.slice(0, parseInt(this.maxPort));
      openSeriesInDisplay({
        dispatch: this.props.dispatch,
        navigate: () => this.props.history.push("/display"),
        openSeries: this.props.openSeries,
        series: toDisplay,
        existingData: series,
      });
      return;
    }

    openSeriesInDisplay({
      dispatch: this.props.dispatch,
      navigate: () => this.props.history.push("/display"),
      openSeries: this.props.openSeries,
      series,
      existingData,
      onGridFull: pending => this.setState({ showSeriesTable: true, series: pending }),
    });
  };

  excludeOpenSeries = (allSeriesArr) => {
    const result = [];
    //get all series number in an array
    const idArr = this.props.openSeries.reduce((all, item, index) => {
      all.push(item.seriesUID);
      return all;
    }, []);
    //if array doesnot include that serie number
    allSeriesArr.forEach((serie) => {
      if (!idArr.includes(serie.seriesUID)) {
        //push that serie in the result arr
        result.push(serie);
      }
    });
    return result;
  };

  closeSeriesTable = () => {
    this.setState({ showSeriesTable: false, series: [] });
    seriesCallSent = null;
  };

  componentDidMount = async () => {
    const order = JSON.parse(sessionStorage.getItem("studyListColumns"));
    const lastLocation = this.props.location && this.props.location.pathname ? this.props.location.pathname : '/'
    this.props.dispatch(setLastLocation(lastLocation));
    this.props.dispatch(clearSelection());
    if (order && order.length) this.setState({ order });
    try {
      if (this.props.pid) {
        await this.getData(this.props.pid);
        await this.defineColumns();
        this.mountEvents();
      }
    } catch (err) {
      console.error(err);
    }
  };

  componentDidUpdate = async (prevProps) => {
    const { lastEventId, refresh } = this.props;

    try {
      if (prevProps.pid !== this.props.pid) {
        await this.getData(this.props.pid);
        await this.defineColumns();
      }

      if (prevProps.lastEventId !== lastEventId && refresh) {
        await this.getData(this.props.pid);
        await this.defineColumns();
      }
    } catch (err) {
      console.log(err);
    }
  };
  getData = async (pid) => {
    const { data: studies } = await getStudies(pid);
    this.setState({ data: studies });
  };

  componentWillUnmount = () => {
    sessionStorage.setItem(
      "studyListColumns",
      JSON.stringify(this.state.order)
    );
  };

  defineColumns = () => {
    const { order } = this.state;
    const tableColumns = [];
    for (let item of order) {
      tableColumns.push(this.studyColumns[item]);
    }
    this.setState({ columns: tableColumns });
  };

  // selectDropdown = (e) => {
  //   e.preventDefault();
  //   e.stopPropagation();
  //   this.setState((state) => ({ dropdownSelected: !state.dropdownSelected }));
  // };

  toggleColumn = async (e) => {
    const index = this.state.order.findIndex(
      (i) => i === parseInt(e.target.value)
    );
    let newOrder;
    if (index >= 0) {
      newOrder = this.state.order
        .slice(0, index)
        .concat(this.state.order.slice(index + 1));
    } else {
      newOrder = [...this.state.order];
      newOrder.push(parseInt(e.target.value));
    }
    await this.setState({ order: newOrder });
    this.defineColumns();
    this.mountEvents();
  };

  handleExpand = (newExpanded, index, event) => {
    this.setState({ expanded: newExpanded });
  };
  render = () => {
    const { order, data, series, showSeriesTable } = this.state;
    return (
      <>
        <div className="flexView" style={{ fontSize: "12px" }}>
          {showSeriesTable && (
            // <SeriesTable series={series} onClose={this.closeSeriesTable} />
            <SelectSerieModal
              seriesPassed={[series]}
              onCancel={this.closeSeriesTable}
            />
          )}
          <ColumnSelect
            order={order}
            onChecked={this.toggleColumn}
            studyColumns={this.studyColumns}
            onClose={this.selectDropdown}
          />
          { this.state.loading && ( <div style={{height: "20px", marginLeft: "20px", width:"100px"}}>
            <PropagateLoader
              color={"#7A8288"}
              loading={this.state.loading}
              margin={"20"}
              />
          </div>)}
          {this.state.data && (
            <StudyTable
              data={data}
              order={order}
              displaySeries={this.displaySeries}
              showingPHI={this.props.showingPHI}
            />
          )}
        </div>
        {this.state.showWarning && (
          <WarningModal
            onOK={() => this.setState({ showWarning: false })}
            title={"No series to display"}
            message={"There is no Series to display in the Study"}
          />
        )}
      </>
    );
  };
}

const mapStateToProps = (state) => {
  return {
    openSeries: state.annotationsListReducer.openSeries,
    lastEventId: state.annotationsListReducer.lastEventId,
    refresh: state.annotationsListReducer.refresh,
    seriesData: state.annotationsListReducer.seriesData,
    showingPHI: state.annotationsListReducer.showingPHI,
  };
};

export default connect(mapStateToProps)(FlexView);
