'use client';

import { createContext, useContext } from 'react';

/** Quem está usando: o dono vê tudo; o colaborador vê o que é dele. */
export const Papel = createContext({ colaborador: false });
export const usePapel = () => useContext(Papel);
