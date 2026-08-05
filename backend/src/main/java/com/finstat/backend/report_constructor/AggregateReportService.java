package com.finstat.backend.report_constructor;

import com.finstat.backend.report_constructor.dto.*;

import java.util.List;
import java.util.UUID;

public interface AggregateReportService {

    List<AggregateReportDto> getAll();

    AggregateReportDto create(CreateAggregateReportRequest req);

    AggregateReportDto update(UUID id, UpdateAggregateReportRequest req);

    void delete(UUID id);

    List<GroupKeyDto> getGroupKeys(UUID aggregateReportId);

    List<GroupKeyDto> saveGroupKeys(UUID aggregateReportId, SaveGroupKeysRequest req);

    List<AggregateColumnDto> getColumns(UUID aggregateReportId);

    AggregateColumnDto addColumn(UUID aggregateReportId, CreateAggregateColumnRequest req);

    AggregateColumnDto updateColumn(UUID aggregateReportId, UUID columnId, UpdateAggregateColumnRequest req);

    void deleteColumn(UUID columnId);

    void reorderColumns(UUID aggregateReportId, ReorderAggregateColumnsRequest req);

    void calculate(UUID aggregateReportId, AggregateCalculateRequest req);

    void calculateRange(UUID aggregateReportId, CalculateRangeRequest req);

    List<AggregateDisplayRowDto> getResults(UUID aggregateReportId, int yearFrom, int monthFrom, int yearTo, int monthTo);
}
