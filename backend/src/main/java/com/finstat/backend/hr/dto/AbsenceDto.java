package com.finstat.backend.hr.dto;

import java.time.LocalDate;
import java.util.UUID;

/** workingDays — кількість буднів у пропуску (довідково). */
public record AbsenceDto(UUID id, String type, LocalDate startDate, LocalDate endDate, int workingDays) {}
