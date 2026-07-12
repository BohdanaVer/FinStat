package com.finstat.backend.hr.dto;

import java.math.BigDecimal;

/** Коротко: професія + ставка, резолвнуті на місяць (для дошки). */
public record DoctorProfessionBriefDto(String professionName, BigDecimal rate) {}
