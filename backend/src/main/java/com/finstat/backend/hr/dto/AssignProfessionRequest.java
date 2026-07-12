package com.finstat.backend.hr.dto;

import java.math.BigDecimal;
import java.util.UUID;

/** Призначити професію зі ставкою на період [validFrom, validTo]; validTo == null = відкритий. */
public record AssignProfessionRequest(
        UUID professionId,
        BigDecimal rate,
        String validFrom,
        String validTo
) {}
