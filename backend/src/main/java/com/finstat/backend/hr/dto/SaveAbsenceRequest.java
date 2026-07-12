package com.finstat.backend.hr.dto;

import java.time.LocalDate;

/** type: VACATION | SICK | BUSINESS_TRIP */
public record SaveAbsenceRequest(String type, LocalDate startDate, LocalDate endDate) {}
