package com.finstat.backend.hr.dto;

import java.util.UUID;

/** Призначити завідувача відділення з місяця fromMonth. doctorId == null = зняти завідувача. */
public record SetHeadRequest(UUID doctorId, String fromMonth) {}
