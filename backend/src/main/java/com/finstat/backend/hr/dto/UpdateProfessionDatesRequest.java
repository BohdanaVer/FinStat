package com.finstat.backend.hr.dto;

/** Змінити період призначення професії: validFrom (0000-01 = від початку), validTo (null = ∞). */
public record UpdateProfessionDatesRequest(String validFrom, String validTo) {}
