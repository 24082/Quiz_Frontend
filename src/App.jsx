import React, { useState, useEffect, useRef } from 'react';
import {
  Container, Paper, Typography, Box, RadioGroup, FormControlLabel,
  Radio, Button, TextField, Card, Alert, Dialog, DialogTitle,
  DialogContent, DialogActions, Chip, LinearProgress, Fade, Grow,
  Zoom, Stack, CircularProgress
} from '@mui/material';
import {
  Science as ScienceIcon, EmojiEvents as EmojiEventsIcon,
  Replay as ReplayIcon, Close as CloseIcon, Timer as TimerIcon,
  Warning as WarningIcon, CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon, Save as SaveIcon, Cloud as CloudIcon
} from '@mui/icons-material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import axios from 'axios';

const theme = createTheme({
  palette: {
    primary: { main: '#6366f1' },
    secondary: { main: '#ec4899' },
    success: { main: '#10b981' },
    warning: { main: '#f59e0b' },
    error: { main: '#ef4444' },
    background: { default: '#f3f4f6' },
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", sans-serif',
    h4: { fontWeight: 700 },
    h6: { fontWeight: 600 },
  },
  shape: { borderRadius: 16 },
});

const api = axios.create({
  baseURL: 'http://localhost:3000',
  headers: { 'Content-Type': 'application/json' },
});

const TOTAL_TIME_SECONDS = 10 * 60;
const TOTAL_QUESTIONS = 10;



const generateNumbers = (operationType, numberType) => {
  const max = numberType === 'Single Digit' ? 9 : 99;
  const min = 1;
  const r = () => Math.floor(Math.random() * (max - min + 1)) + min;

  if (operationType === 'Multiplication') {
    const cap = numberType === 'Single Digit' ? 9 : 12;
    const n1 = Math.floor(Math.random() * cap) + 1;
    const n2 = Math.floor(Math.random() * cap) + 1;
    return { num1: n1, num2: n2, num3: null, answer: n1 * n2 };
  }
  if (operationType === 'Division') {
    const divisor = Math.floor(Math.random() * 9) + 1;
    const quotient = Math.floor(Math.random() * 12) + 1;
    return { num1: divisor * quotient, num2: divisor, num3: null, answer: quotient };
  }
  const num1 = r(), num2 = r();


  if (operationType === 'Subtraction') return { num1, num2, num3: null, answer: num1 - num2 };
  return { num1, num2, num3: null, answer: num1 + num2 };
};

const generateAllQuestions = (operationType, numberType, count) =>
  Array.from({ length: count }, (_, i) => ({
    id: i,
    ...generateNumbers(operationType, numberType),
    quiztype: operationType,
    numbertype: numberType,
  }));

const formatTime = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const sym = (t) => ({ Addition: '+', Subtraction: '−', Multiplication: '×', Division: '÷' }[t] || '+');

// ─── Component ───

export default function QuizApp() {
  const [operationType, setOperationType] = useState('Addition');
  const [numberType, setNumberType]       = useState('Single Digit');
  const [quizStarted, setQuizStarted]     = useState(false);
  const [questions, setQuestions]         = useState([]);
  const [currentIdx, setCurrentIdx]       = useState(0);
  const [userAnswer, setUserAnswer]       = useState('');
  const [userAnswers, setUserAnswers]     = useState([]);
  const [quizCompleted, setQuizCompleted] = useState(false);
  const [openDialog, setOpenDialog]       = useState(false);
  const [finalScore, setFinalScore]       = useState(0);
  const [finalResults, setFinalResults]   = useState([]);
  const [timeLeft, setTimeLeft]           = useState(TOTAL_TIME_SECONDS);
  const [timerActive, setTimerActive]     = useState(false);
  const [timeExpired, setTimeExpired]     = useState(false);

  
  const [sessionId, setSessionId]       = useState(null);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [saveError, setSaveError]       = useState(null);

  
  const userAnswersRef = useRef([]);
  const userAnswerRef  = useRef('');
  const questionsRef   = useRef([]);
  const currentIdxRef  = useRef(0);
  const sessionIdRef   = useRef(null);


  userAnswersRef.current = userAnswers;
  userAnswerRef.current  = userAnswer;
  questionsRef.current   = questions;
  currentIdxRef.current  = currentIdx;
  sessionIdRef.current   = sessionId;

  
  useEffect(() => {
    if (!timerActive || quizCompleted) return;

    const id = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(id);
          setTimerActive(false);
          setTimeExpired(true);

          
          setUserAnswer(current => {
            if (current && !isNaN(current)) {
              const currentQ = questionsRef.current[currentIdxRef.current];
              if (currentQ) {
                const parsed = parseInt(current);
                const record = {
                  questionNumber: currentIdxRef.current + 1,
                  num1:           currentQ.num1,
                  num2:           currentQ.num2,
                  num3:           currentQ.num3,
                  correctAnswer:  currentQ.answer,
                  userAnswer:     parsed,
                  isCorrect:      parsed === currentQ.answer,
                  quiztype:       currentQ.quiztype,
                  numberType:     currentQ.numbertype,
                };
                persistAnswer(record);
              }
            }
            return current;
          });

          
          setTimeout(() => {
            fetchResultsFromBackend();
          }, 500);

          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(id);
  }, [timerActive, quizCompleted]);

  // ─── Start quiz ─────
  const startQuiz = async () => {
    try {
      const { data } = await api.post('/Quiz/session');
      if (!data.success) throw new Error('Failed to create session');
      setSessionId(data.sessionId);
    } catch (err) {
      console.error('Could not create session:', err);
      setSessionId(null);
    }

    setQuestions(generateAllQuestions(operationType, numberType, TOTAL_QUESTIONS));
    setQuizStarted(true);
    setCurrentIdx(0);
    setUserAnswers([]);
    setQuizCompleted(false);
    setTimeExpired(false);
    setTimeLeft(TOTAL_TIME_SECONDS);
    setTimerActive(true);
    setUserAnswer('');
    setSaveError(null);
  };

  
  const persistAnswer = async (record) => {
    if (!sessionIdRef.current) return;
    setSavingAnswer(true);
    setSaveError(null);
    try {
      await api.post('/Quiz/session/answer', {
        sessionId:      sessionIdRef.current,
        questionNumber: record.questionNumber,
        num1:           record.num1,
        num2:           record.num2,
        num3:           record.num3,
        quiztype:       record.quiztype,
        numbertype:     record.numberType,
        correctAnswer:  record.correctAnswer,
        userAnswer:     record.userAnswer,
        isCorrect:      record.isCorrect,
      });
    } catch (err) {
      console.error('Save answer failed:', err);
      setSaveError('Answer not saved to server');
    } finally {
      setSavingAnswer(false);
    }
  };

  const goToNextQuestion = async () => {
    if (!userAnswer || isNaN(userAnswer)) return;

    const q = questions[currentIdx];
    const parsed = parseInt(userAnswer);
    const isCorrect = parsed === q.answer;

    const record = {
      questionNumber: currentIdx + 1,
      num1:           q.num1,
      num2:           q.num2,
      num3:           q.num3,
      correctAnswer:  q.answer,
      userAnswer:     parsed,
      isCorrect,
      quiztype:       q.quiztype,
      numberType:     q.numbertype,
    };

    await persistAnswer(record);

    const updatedAnswers = [...userAnswers, record];
    setUserAnswers(updatedAnswers);
    setUserAnswer('');

    if (currentIdx + 1 >= TOTAL_QUESTIONS) {
      await fetchResultsFromBackend();
    } else {
      setCurrentIdx(currentIdx + 1);
    }
  };

  
  const fetchResultsFromBackend = async () => {
    try {
      const sid = sessionIdRef.current;
      if (!sid) {
        const answers = userAnswersRef.current;
        const score   = answers.filter(a => a.isCorrect).length;
        setFinalScore(score);
        setFinalResults(answers);
        setQuizCompleted(true);
        setQuizStarted(false);
        setOpenDialog(true);
        return;
      }

      const { data } = await api.get(`/Quiz/session/${sid}`);
      setFinalScore(data.correctAnswers);
      setFinalResults(data.data);
      setQuizCompleted(true);
      setQuizStarted(false);
      setOpenDialog(true);
    } catch (err) {
      console.error('Failed to fetch results:', err);
     
      const answers = userAnswersRef.current;
      const score   = answers.filter(a => a.isCorrect).length;
      setFinalScore(score);
      setFinalResults(answers);
      setQuizCompleted(true);
      setQuizStarted(false);
      setOpenDialog(true);
    }
  };

  
  const resetQuiz = () => {
    setQuizStarted(false);   setQuizCompleted(false);
    setCurrentIdx(0);        setUserAnswers([]);
    setOpenDialog(false);    setTimeLeft(TOTAL_TIME_SECONDS);
    setTimeExpired(false);   setTimerActive(false);
    setUserAnswer('');       setFinalScore(0);
    setFinalResults([]);     setQuestions([]);
    setSessionId(null);      setSaveError(null);
  };

  // ─── Render helpers ─────
  const renderQuestion = () => {
    if (!questions.length || currentIdx >= questions.length) return null;
    const q = questions[currentIdx];
    return `${q.num1} ${sym(q.quiztype)} ${q.num2} = ?`;
  };

  const timerColor = timeLeft <= 60 ? 'error' : timeLeft <= 180 ? 'warning' : 'primary';
  const timerPct   = (timeLeft / TOTAL_TIME_SECONDS) * 100;
  const accuracy   = finalResults.length ? Math.round((finalScore / finalResults.length) * 100) : 0;

  
  return (
    <ThemeProvider theme={theme}>
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Fade in timeout={800}>
          <Paper elevation={0} sx={{ borderRadius: 4, overflow: 'hidden', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>

            {/* Header */}
            <Box sx={{ p: 4, color: 'white', textAlign: 'center' }}>
              <ScienceIcon sx={{ fontSize: 48, mb: 1 }} />
              <Typography variant="h4" fontWeight="bold" gutterBottom>Math Quiz Challenge</Typography>
              <Typography variant="subtitle1" sx={{ opacity: 0.9 }}>Test your math skills with fun exercises!</Typography>
              <Chip label="Welcome, User" sx={{ mt: 2, bgcolor: 'rgba(255,255,255,0.2)', color: 'white' }} />
              {sessionId && (
                <Chip
                  icon={<CloudIcon sx={{ color: 'white !important' }} />}
                  label={`Session: ${sessionId.slice(0, 8)}…`}
                  sx={{ mt: 1, ml: 1, bgcolor: 'rgba(255,255,255,0.15)', color: 'white', fontSize: '0.7rem' }}
                />
              )}
            </Box>

            {/* Setup */}
            {!quizStarted && !quizCompleted && (
              <Grow in timeout={500}>
                <Box sx={{ bgcolor: 'white', p: 4 }}>
                  <Typography variant="h6" gutterBottom fontWeight={600}>Quiz Options</Typography>

                  <Box sx={{ mb: 4 }}>
                    <Typography variant="subtitle2" color="textSecondary" gutterBottom>Operation Type</Typography>
                    <RadioGroup row value={operationType} onChange={e => setOperationType(e.target.value)}>
                      {['Addition', 'Subtraction', 'Multiplication', 'Division'].map(op => (
                        <FormControlLabel key={op} value={op} control={<Radio />} label={op} />
                      ))}
                    </RadioGroup>
                  </Box>

                  <Box sx={{ mb: 4 }}>
                    <Typography variant="subtitle2" color="textSecondary" gutterBottom>Number Type</Typography>
                    <RadioGroup row value={numberType} onChange={e => setNumberType(e.target.value)}>
                      <FormControlLabel value="Single Digit" control={<Radio />} label="Single Digit (1-9)" />
                      <FormControlLabel value="Double Digit" control={<Radio />} label="Double Digit (10-99)" />
                    </RadioGroup>
                  </Box>

                  <Alert severity="info" sx={{ mb: 3 }}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <TimerIcon />
                      <Typography variant="body2">
                        <strong>10 minutes</strong> • {TOTAL_QUESTIONS} questions • each answer saved to DB instantly
                      </Typography>
                    </Stack>
                  </Alert>

                  <Button fullWidth variant="contained" size="large" onClick={startQuiz}
                    sx={{ py: 1.5, borderRadius: 3, fontSize: '1.1rem', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
                    Start Quiz 🚀
                  </Button>
                </Box>
              </Grow>
            )}

            {/* Quiz */}
            {quizStarted && !quizCompleted && (
              <Zoom in timeout={500}>
                <Box sx={{ bgcolor: 'white', p: 4 }}>

                  
                  <Box sx={{ mb: 3 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                      <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <TimerIcon fontSize="small" /> Time Remaining:
                      </Typography>
                      <Typography variant="h6" fontWeight="bold" color={timerColor} sx={{ fontFamily: 'monospace' }}>
                        {formatTime(timeLeft)}
                      </Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={timerPct} color={timerColor} sx={{ borderRadius: 2, height: 8 }} />
                    {timeLeft <= 60 && (
                      <Alert severity="warning" icon={<WarningIcon />} sx={{ mt: 1, py: 0 }}>
                        <Typography variant="caption">Less than 1 minute remaining!</Typography>
                      </Alert>
                    )}
                  </Box>

                  
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Typography variant="h6" fontWeight="bold">
                      Question {currentIdx + 1} of {TOTAL_QUESTIONS}
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="center">
                      {saveError && <Chip label="⚠ Not saved" color="warning" size="small" />}
                      {savingAnswer && <CircularProgress size={16} />}
                      {!savingAnswer && !saveError && userAnswers.length > 0 && (
                        <Chip icon={<SaveIcon />} label="Saved" color="success" size="small" variant="outlined" />
                      )}
                      <Chip label={`${userAnswers.length}/${TOTAL_QUESTIONS}`} color="primary" variant="outlined" icon={<EmojiEventsIcon />} />
                    </Stack>
                  </Box>
                  <LinearProgress variant="determinate" value={(userAnswers.length / TOTAL_QUESTIONS) * 100} sx={{ mb: 3, borderRadius: 2, height: 8 }} />

                 
                  <Card elevation={3} sx={{ textAlign: 'center', py: 6, mb: 3, background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)' }}>
                    <Typography variant="h2" fontWeight="bold" sx={{ fontFamily: 'monospace' }}>
                      {renderQuestion()}
                    </Typography>
                  </Card>

                  <TextField
                    fullWidth label="Your Answer" type="number"
                    value={userAnswer}
                    onChange={e => setUserAnswer(e.target.value)}
                    onKeyPress={e => e.key === 'Enter' && userAnswer && !savingAnswer && goToNextQuestion()}
                    autoFocus sx={{ mb: 2 }}
                    InputProps={{ sx: { borderRadius: 3 } }}
                  />

                  <Button fullWidth variant="contained" onClick={goToNextQuestion}
                    disabled={!userAnswer || savingAnswer}
                    sx={{ py: 1.5, borderRadius: 3 }}
                    startIcon={savingAnswer ? <CircularProgress size={18} color="inherit" /> : null}>
                    {savingAnswer
                      ? 'Saving…'
                      : currentIdx + 1 === TOTAL_QUESTIONS ? 'Finish Quiz' : 'Next Question →'}
                  </Button>
                </Box>
              </Zoom>
            )}
          </Paper>
        </Fade>

        
        <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="md" fullWidth>
          <DialogTitle sx={{ textAlign: 'center', pb: 1 }}>
            <EmojiEventsIcon sx={{ fontSize: 60, color: 'gold' }} />
            <Typography variant="h5" fontWeight="bold" mt={1}>
              {timeExpired ? "Time's Up! ⏰" : 'Quiz Completed! 🎉'}
            </Typography>
          </DialogTitle>
          <DialogContent>
            <Box sx={{ textAlign: 'center', py: 2 }}>
              <Typography variant="h2" fontWeight="bold" color="primary">{finalScore} / {TOTAL_QUESTIONS}</Typography>
              <Typography variant="h6" color="textSecondary" gutterBottom>Your Final Score</Typography>

              {sessionId && (
                <Alert severity="success" icon={<CloudIcon />} sx={{ mt: 1, mb: 1 }}>
                  All answers saved • Session: <strong>{sessionId.slice(0, 8)}…</strong>
                </Alert>
              )}

              {timeExpired && (
                <Alert severity="warning" sx={{ mt: 1 }}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <TimerIcon />
                    <Typography>Time expired! Answered {finalResults.length} of {TOTAL_QUESTIONS}.</Typography>
                  </Stack>
                </Alert>
              )}

              <Box sx={{ mt: 2 }}>
                <Chip
                  label={`Accuracy: ${accuracy}%`}
                  color={finalScore >= TOTAL_QUESTIONS * 0.7 ? 'success' : finalScore >= TOTAL_QUESTIONS * 0.4 ? 'warning' : 'error'}
                  sx={{ fontSize: '1.2rem', p: 2 }}
                />
              </Box>

              {finalScore === TOTAL_QUESTIONS && !timeExpired && (
                <Alert severity="success" sx={{ mt: 2 }}>Perfect score! You are a math genius! 🎉</Alert>
              )}

             
              {finalResults.length > 0 && (
                <Box sx={{ mt: 4, textAlign: 'left' }}>
                  <Typography variant="h6" gutterBottom fontWeight="bold">Answer Review</Typography>
                  <Box sx={{ maxHeight: 400, overflow: 'auto' }}>
                    {finalResults.map((r, i) => (
                      <Card key={i} sx={{ mb: 2, p: 2 }} variant="outlined">
                        <Stack direction="row" alignItems="center" spacing={2}>
                          {r.isCorrect ? <CheckCircleIcon color="success" /> : <CancelIcon color="error" />}
                          <Box flex={1}>
                            <Typography variant="body2" color="textSecondary">Question {r.questionNumber}</Typography>
                            <Typography variant="body1">{r.num1} {sym(r.quiztype)} {r.num2} = ?</Typography>
                            <Typography variant="body2">
                              Your answer: <strong>{r.userAnswer ?? 'Not answered'}</strong> | Correct: <strong>{r.correctAnswer}</strong>
                            </Typography>
                          </Box>
                          <Chip
                            label={r.userAnswer === null ? 'Skipped' : r.isCorrect ? 'Correct' : 'Wrong'}
                            color={r.userAnswer === null ? 'default' : r.isCorrect ? 'success' : 'error'}
                            size="small"
                          />
                        </Stack>
                      </Card>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          </DialogContent>
          <DialogActions sx={{ justifyContent: 'center', pb: 3 }}>
            <Button variant="outlined" onClick={resetQuiz} startIcon={<ReplayIcon />}>Try Again</Button>
            <Button variant="contained" onClick={() => setOpenDialog(false)} startIcon={<CloseIcon />}>Close</Button>
          </DialogActions>
        </Dialog>
      </Container>
    </ThemeProvider>
  );
}