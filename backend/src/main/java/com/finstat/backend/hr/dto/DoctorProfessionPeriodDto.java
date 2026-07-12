package com.finstat.backend.hr.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record DoctorProfessionPeriodDto(
        UUID id,
        UUID professionId,
        String professionName,
        String validFrom,
        String validTo,
        BigDecimal rate
) {}
